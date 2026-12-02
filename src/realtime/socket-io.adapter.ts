import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions } from 'socket.io';

export class SocketIoAdapter extends IoAdapter {
  constructor(app: INestApplication) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions) {
    const allowed = allowedOrigins();
    return super.createIOServer(port, {
      ...options,
      cors: {
        origin: (origin, callback) => {
          if (!origin || allowed.has(origin)) {
            callback(null, true);
            return;
          }
          callback(new Error('Origin not allowed'), false);
        },
        credentials: true,
      },
    });
  }
}

function allowedOrigins(): Set<string> {
  const raw = [
    process.env.ADMIN_CORS_ORIGINS || 'http://localhost:3001',
    process.env.FRONTEND_CORS_ORIGINS || '',
  ].join(',');
  return new Set(
    raw
      .split(',')
      .map((value) => value.trim().replace(/\/$/, ''))
      .filter(Boolean),
  );
}
