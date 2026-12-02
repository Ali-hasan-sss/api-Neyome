import { HttpException, Logger, UsePipes, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthService, JwtPayload } from '../../auth/auth.service';
import { ChatNotifier } from './chat.notifier';
import { ChatService } from './chat.service';
import { ChatTypingDto, DeleteChatMessagesDto, SendChatMessageDto } from './dto/chat.dto';

@WebSocketGateway({ namespace: '/chat' })
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
    private readonly config: ConfigService,
    private readonly chat: ChatService,
    private readonly notifier: ChatNotifier,
  ) {}

  afterInit(server: Server) {
    this.notifier.bind(server);
  }

  async handleConnection(client: Socket) {
    try {
      this.assertApiKey(client);
      const userId = await this.authenticate(client);
      client.data.userId = userId;
      await client.join(`user:${userId}`);
    } catch (error) {
      this.logger.warn(`Chat socket rejected: ${error instanceof Error ? error.message : 'unauthorized'}`);
      client.emit('chat:error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  @SubscribeMessage('chat:send')
  async send(@ConnectedSocket() client: Socket, @MessageBody() dto: SendChatMessageDto) {
    const userId = this.requireUser(client);
    if (!userId) return this.unauthorized();
    try {
      const data = await this.chat.send(userId, dto);
      return { success: true, data, message: 'Message sent' };
    } catch (error) {
      return this.failure(error);
    }
  }

  @SubscribeMessage('chat:delete')
  async remove(@ConnectedSocket() client: Socket, @MessageBody() dto: DeleteChatMessagesDto) {
    const userId = this.requireUser(client);
    if (!userId) return this.unauthorized();
    try {
      const data = await this.chat.deleteMessages(userId, dto.ids);
      return { success: true, data, message: 'Messages deleted' };
    } catch (error) {
      return this.failure(error);
    }
  }

  @SubscribeMessage('chat:typing')
  async typing(@ConnectedSocket() client: Socket, @MessageBody() dto: ChatTypingDto) {
    const userId = this.requireUser(client);
    if (!userId) return this.unauthorized();
    try {
      await this.chat.assertCanSignal(userId, dto.recipientId);
      this.notifier.typing(userId, dto.recipientId, dto.typing);
      return { success: true };
    } catch (error) {
      return this.failure(error);
    }
  }

  private requireUser(client: Socket): string | null {
    const userId = client.data?.userId;
    return typeof userId === 'string' ? userId : null;
  }

  private async authenticate(client: Socket): Promise<string> {
    const token = this.readToken(client);
    if (!token) throw new Error('Missing token');
    const payload = await this.jwt.verifyAsync<JwtPayload>(token);
    const user = await this.auth.validateToken(payload);
    if (!user) throw new Error('Invalid token');
    return user.id;
  }

  private readToken(client: Socket): string | undefined {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }
    const header = client.handshake.headers.authorization;
    if (typeof header === 'string' && /^bearer\s+/i.test(header)) {
      return header.replace(/^bearer\s+/i, '').trim();
    }
    return undefined;
  }

  private assertApiKey(client: Socket) {
    const expected = this.config.get<string>('API_KEY');
    if (!expected) {
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw new Error('API key not configured');
      }
      return;
    }
    const fromAuth = client.handshake.auth?.apiKey;
    const header = client.handshake.headers['x-api-key'];
    const provided = typeof fromAuth === 'string' ? fromAuth : Array.isArray(header) ? header[0] : header;
    if (!provided || provided !== expected) throw new Error('Invalid API key');
  }

  private unauthorized() {
    return { success: false, statusCode: 401, message: 'Unauthorized' };
  }

  private failure(error: unknown) {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      const message =
        typeof response === 'string'
          ? response
          : ((response as { message?: string | string[] }).message ?? error.message);
      return { success: false, statusCode: error.getStatus(), message };
    }
    return { success: false, statusCode: 500, message: 'Chat request failed' };
  }
}
