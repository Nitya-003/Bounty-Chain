import type { Express } from "express";
import { createServer, type Server } from "http";
import express, { Request, Response } from 'express';
import { body, validationResult, query } from 'express-validator';
import rateLimit from 'express-rate-limit';
import { storage } from "./storage";
import { 
  generateAccessToken, 
  generateRefreshToken, 
  verifyRefreshToken, 
  hashPassword, 
  comparePassword,
  authenticateToken,
  authorizeRole,
  AuthRequest 
} from './auth';
import { WebSocketService } from './websocket';

let wsService: WebSocketService;

export async function registerRoutes(app: Express): Promise<Server> {
  const router = express.Router();

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 5, 
    message: { error: 'Too many authentication attempts, try again later' },
    standardHeaders: true,
    legacyHeaders: false,
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 100, 
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.use('/auth', authLimiter);
  router.use(apiLimiter);

  router.post('/auth/signup', [
    body('username').isLength({ min: 3 }).withMessage('Username must be at least 3 characters'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ], async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { username, email, password } = req.body;

    try {
      const existingUser = await storage.getUserByUsername(username);
      if (existingUser) {
        return res.status(409).json({ error: 'Username already exists' });
      }

      const hashedPassword = await hashPassword(password);
      const user = await storage.createUser({
        username,
        email,
        password: hashedPassword
      });

      const tokenPayload = { id: user.id, username: user.username, email: user.email, role: 'admin' };
      const accessToken = generateAccessToken(tokenPayload);
      const refreshToken = generateRefreshToken(tokenPayload);

      res.status(201).json({
        message: 'User created successfully',
        user: { id: user.id, username: user.username, email: user.email, role: 'admin' },
        accessToken,
        refreshToken
      });
    } catch (error) {
      console.error('Signup error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/auth/login', [
    body('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ], async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { username, password } = req.body;

    try {
      const user = await storage.getUserByUsername(username);
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const isValidPassword = await comparePassword(password, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const tokenPayload = { id: user.id, username: user.username, email: user.email, role: 'admin' };
      const accessToken = generateAccessToken(tokenPayload);
      const refreshToken = generateRefreshToken(tokenPayload);

      res.json({
        message: 'Login successful',
        user: { id: user.id, username: user.username, email: user.email, role: 'admin' },
        accessToken,
        refreshToken
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  router.post('/auth/refresh', [
    body('refreshToken').notEmpty().withMessage('Refresh token is required'),
  ], async (req: Request, res: Response) => {
    const { refreshToken } = req.body;

    try {
      const decoded = verifyRefreshToken(refreshToken);
      if (!decoded) {
        return res.status(403).json({ error: 'Invalid refresh token' });
      }

      const user = await storage.getUser(decoded.id);
      if (!user) {
        return res.status(403).json({ error: 'User not found' });
      }

      const tokenPayload = { id: user.id, username: user.username, email: user.email, role: 'admin' };
      const newAccessToken = generateAccessToken(tokenPayload);
      const newRefreshToken = generateRefreshToken(tokenPayload);

      res.json({
        accessToken: newAccessToken,
        refreshToken: newRefreshToken
      });
    } catch (error) {
      console.error('Refresh token error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });


  router.get('/system/health', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const health = await storage.getSystemStatus();
      res.json({
        status: 'operational',
        data: health || {
          voltage: '12.4V',
          current: '2.1A',
          connectivity: 98,
          battery: 87,
          solar: 94,
          lastUpdate: new Date()
        }
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get system health' });
    }
  });

  router.get('/system/devices', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const devices = await storage.getDroneStatus();
      res.json({
        devices: devices.map(device => ({
          id: device.id,
          name: device.name,
          type: 'drone',
          status: device.status,
          battery: device.battery,
          lastSeen: device.lastUpdate
        }))
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get devices' });
    }
  });


  router.get('/events', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const events = await storage.getIntrusionEvents();
      res.json({ events });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get intrusion events' });
    }
  });

  router.get('/events/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const events = await storage.getIntrusionEvents();
      const event = events.find(e => e.id === req.params.id);
      if (!event) {
        return res.status(404).json({ error: 'Event not found' });
      }
      res.json({ event });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get event details' });
    }
  });

  router.post('/events/mock', authenticateToken, authorizeRole(['admin']), async (req: AuthRequest, res: Response) => {
    const mockEvent = {
      id: Date.now().toString(),
      type: req.body.type || 'human',
      severity: req.body.severity || 'critical',
      sector: req.body.sector || 'A',
      zone: req.body.zone || '3',
      timestamp: new Date(),
      resolved: false,
      description: req.body.description || 'Mock intrusion event for testing'
    };

    if (wsService) {
      wsService.broadcastIntrusionEvent(mockEvent);
    }

    res.json({ event: mockEvent, message: 'Mock event created and broadcasted' });
  });


  router.post('/drone/:id/launch', authenticateToken, authorizeRole(['admin', 'operator']), async (req: AuthRequest, res: Response) => {
    const droneId = req.params.id;
    
    const telemetry = {
      droneId,
      action: 'launch',
      status: 'active',
      mission: 'Patrol Launch',
      timestamp: new Date(),
      location: { lat: 40.7128, lng: -74.0060 },
      battery: 95
    };

    if (wsService) {
      wsService.broadcastDroneTelemetry(telemetry);
    }

    res.json({ message: `Drone ${droneId} launched successfully`, telemetry });
  });

  router.post('/drone/:id/track', authenticateToken, authorizeRole(['admin', 'operator']), async (req: AuthRequest, res: Response) => {
    const droneId = req.params.id;
    const { target } = req.body;
    
    const telemetry = {
      droneId,
      action: 'track',
      status: 'tracking',
      mission: `Tracking target: ${target || 'Unknown'}`,
      timestamp: new Date(),
      location: { lat: 40.7128, lng: -74.0060 },
      battery: 85
    };

    if (wsService) {
      wsService.broadcastDroneTelemetry(telemetry);
    }

    res.json({ message: `Drone ${droneId} now tracking target`, telemetry });
  });

  router.post('/drone/:id/return', authenticateToken, authorizeRole(['admin', 'operator']), async (req: AuthRequest, res: Response) => {
    const droneId = req.params.id;
    
    const telemetry = {
      droneId,
      action: 'return',
      status: 'returning',
      mission: 'Returning to base',
      timestamp: new Date(),
      location: { lat: 40.7128, lng: -74.0060 },
      battery: 75
    };

    if (wsService) {
      wsService.broadcastDroneTelemetry(telemetry);
    }

    res.json({ message: `Drone ${droneId} returning to base`, telemetry });
  });

  router.get('/drone/:id/telemetry', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const drones = await storage.getDroneStatus();
      const drone = drones.find(d => d.id === req.params.id);
      if (!drone) {
        return res.status(404).json({ error: 'Drone not found' });
      }
      res.json({ telemetry: drone });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get drone telemetry' });
    }
  });


  router.get('/alerts', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const alerts = await storage.getAlerts();
      res.json({ alerts });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get alerts' });
    }
  });

  router.post('/alerts/mock', authenticateToken, authorizeRole(['admin']), async (req: AuthRequest, res: Response) => {
    const mockAlert = {
      id: Date.now().toString(),
      title: req.body.title || 'Test Alert',
      message: req.body.message || 'This is a mock alert for testing purposes',
      severity: req.body.severity || 'warning',
      timestamp: new Date(),
      dismissed: false
    };

    if (wsService) {
      wsService.broadcastAlert(mockAlert);
    }

    res.json({ alert: mockAlert, message: 'Mock alert created and broadcasted' });
  });


  router.get('/community/feed', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const messages = await storage.getCommunityMessages();
      res.json({ messages });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get community feed' });
    }
  });

  router.post('/community/message', authenticateToken, [
    body('message').isLength({ min: 1, max: 500 }).withMessage('Message must be 1-500 characters'),
    body('priority').optional().isIn(['normal', 'high']).withMessage('Priority must be normal or high'),
  ], async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const message = {
      id: Date.now().toString(),
      sender: req.user!.username,
      message: req.body.message,
      timestamp: new Date(),
      priority: req.body.priority || 'normal'
    };

    res.json({ message: 'Message posted successfully', data: message });
  });


  router.get('/blog/posts', async (req: Request, res: Response) => {
    try {
      const posts = await storage.getBlogPosts();
      res.json({ posts });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get blog posts' });
    }
  });

  router.post('/blog/posts', authenticateToken, authorizeRole(['admin']), [
    body('title').isLength({ min: 5 }).withMessage('Title must be at least 5 characters'),
    body('content').isLength({ min: 10 }).withMessage('Content must be at least 10 characters'),
    body('author').notEmpty().withMessage('Author is required'),
  ], async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const post = await storage.createBlogPost({
        title: req.body.title,
        content: req.body.content,
        author: req.body.author,
        tags: req.body.tags || []
      });

      res.status(201).json({ post, message: 'Blog post created successfully' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to create blog post' });
    }
  });


  router.get('/posts', authenticateToken, async (req: AuthRequest, res: Response) => {
    try {
      const posts = await storage.getUserPosts();
      res.json({ posts });
    } catch (error) {
      res.status(500).json({ error: 'Failed to get user posts' });
    }
  });

  router.post('/posts', authenticateToken, [
    body('content').isLength({ min: 1, max: 1000 }).withMessage('Content must be 1-1000 characters'),
  ], async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      const post = await storage.createUserPost({
        userId: req.user!.id,
        content: req.body.content,
        imageUrl: req.body.imageUrl || null
      });

      res.status(201).json({ post, message: 'Post created successfully' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to create post' });
    }
  });


  router.get('/reports/daily', authenticateToken, async (req: AuthRequest, res: Response) => {
    const report = {
      date: new Date().toISOString().split('T')[0],
      summary: {
        totalEvents: 24,
        criticalEvents: 8,
        warningEvents: 16,
        resolvedEvents: 20
      },
      hourlyBreakdown: Array.from({ length: 24 }, (_, i) => ({
        hour: i,
        events: Math.floor(Math.random() * 10)
      })),
      topSectors: [
        { sector: 'A', events: 8 },
        { sector: 'B', events: 6 },
        { sector: 'C', events: 5 },
        { sector: 'D', events: 5 }
      ]
    };

    res.json({ report });
  });

  router.get('/reports/monthly', authenticateToken, async (req: AuthRequest, res: Response) => {
    const report = {
      month: new Date().toISOString().substring(0, 7),
      summary: {
        totalEvents: 720,
        criticalEvents: 240,
        warningEvents: 480,
        averageResponseTime: '4.2 minutes'
      },
      dailyTrend: Array.from({ length: 30 }, (_, i) => ({
        day: i + 1,
        events: Math.floor(Math.random() * 50) + 10
      })),
      threatTypes: [
        { type: 'human', count: 300, percentage: 41.7 },
        { type: 'animal', count: 250, percentage: 34.7 },
        { type: 'vehicle', count: 170, percentage: 23.6 }
      ]
    };

    res.json({ report });
  });

  router.get('/health', (req: Request, res: Response) => {
    res.json({ 
      status: 'healthy', 
      timestamp: new Date().toISOString(),
      service: 'SecureLine Backend API',
      version: '1.0.0'
    });
  });

  app.use('/api', router);

  const httpServer = createServer(app);
  wsService = new WebSocketService(httpServer);

  return httpServer;
}
