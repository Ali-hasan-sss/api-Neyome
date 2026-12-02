import { Injectable } from '@nestjs/common';
import { Namespace, Server } from 'socket.io';

type ChatSocketServer = Server | Namespace;

@Injectable()
export class ChatNotifier {
  private server: ChatSocketServer | null = null;

  bind(server: ChatSocketServer) {
    this.server = server;
  }

  message(message: { senderId: string; recipientId: string }) {
    this.emit([message.senderId, message.recipientId], 'chat:message', message);
  }

  deleted(userIds: string[], ids: string[]) {
    this.emit(userIds, 'chat:deleted', { ids });
  }

  typing(fromUserId: string, toUserId: string, typing: boolean) {
    this.emit([toUserId], 'chat:typing', { userId: fromUserId, typing });
  }

  private emit(userIds: string[], event: string, payload: unknown) {
    if (!this.server) return;
    const rooms = [...new Set(userIds.filter(Boolean))].map((id) => `user:${id}`);
    if (!rooms.length) return;
    this.server.to(rooms).emit(event, payload);
  }
}
