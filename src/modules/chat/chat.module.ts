import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatBlock } from '../../entities/chat-block.entity';
import { ChatMessage } from '../../entities/chat-message.entity';
import { ChatReport } from '../../entities/chat-report.entity';
import { User } from '../../entities/user.entity';
import { AdminGuard } from '../../admin/guards/admin.guard';
import { AuthModule } from '../../auth/auth.module';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { ChatAdminController } from './chat-admin.controller';
import { ChatGateway } from './chat.gateway';
import { ChatNotifier } from './chat.notifier';

@Module({
  imports: [TypeOrmModule.forFeature([ChatBlock, ChatMessage, ChatReport, User]), AuthModule],
  controllers: [ChatController, ChatAdminController],
  providers: [ChatService, ChatGateway, ChatNotifier, AdminGuard],
})
export class ChatModule {}
