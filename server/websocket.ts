import { Server as HTTPServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { verifyAccessToken } from './auth';

export class WebSocketService {
  private io: SocketIOServer;

  constructor(server: HTTPServer) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"]
      }
    });

    this.setupAuthentication();
    this.setupEventHandlers();
  }

  private setupAuthentication() {
    this.io.use((socket, next) => {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication error: Token required'));
      }

      const decoded = verifyAccessToken(token);
      if (!decoded) {
        return next(new Error('Authentication error: Invalid token'));
      }

      socket.data.user = decoded;
      next();
    });
  }

  private setupEventHandlers() {
    this.io.on('connection', (socket) => {
      console.log(`User connected: ${socket.data.user?.username} (${socket.id})`);
      
      const userRole = socket.data.user?.role || 'user';
      socket.join(userRole);
      socket.join(`user_${socket.data.user?.id}`);

      socket.on('subscribe_alerts', () => {
        socket.join('alerts');
        console.log(`User ${socket.data.user?.username} subscribed to alerts`);
      });

      socket.on('subscribe_system_health', () => {
        socket.join('system_health');
        console.log(`User ${socket.data.user?.username} subscribed to system health`);
      });

      socket.on('subscribe_intrusion_events', () => {
        socket.join('intrusion_events');
        console.log(`User ${socket.data.user?.username} subscribed to intrusion events`);
      });

      socket.on('subscribe_drone_telemetry', () => {
        socket.join('drone_telemetry');
        console.log(`User ${socket.data.user?.username} subscribed to drone telemetry`);
      });

      socket.on('disconnect', () => {
        console.log(`User disconnected: ${socket.data.user?.username} (${socket.id})`);
      });
    });
  }

  public broadcastAlert(alert: any) {
    this.io.to('alerts').emit('new_alert', alert);
  }

  public broadcastIntrusionEvent(event: any) {
    this.io.to('intrusion_events').emit('new_intrusion_event', event);
  }

  public broadcastSystemHealth(health: any) {
    this.io.to('system_health').emit('system_health_update', health);
  }

  public broadcastDroneTelemetry(telemetry: any) {
    this.io.to('drone_telemetry').emit('drone_telemetry_update', telemetry);
  }

  public sendToUser(userId: string, event: string, data: any) {
    this.io.to(`user_${userId}`).emit(event, data);
  }

  public sendToRole(role: string, event: string, data: any) {
    this.io.to(role).emit(event, data);
  }

  public getIO() {
    return this.io;
  }
}

export let wsService: WebSocketService;
