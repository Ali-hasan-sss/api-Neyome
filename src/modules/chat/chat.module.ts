import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatBlock } from '../../entities/chat-block.entity';
import { ChatMessage } from '../../entities/chat-message.entity';
import { ChatReport } from '../../entities/chat-report.entity';
import { User } from '../../entities/user.entity';
import { AdminGuard } from '../../admin/guards/admin.guard';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { ChatAdminController } from './chat-admin.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ChatBlock, ChatMessage, ChatReport, User])],
  controllers: [ChatController, ChatAdminController],
  providers: [ChatService, AdminGuard],
})
export class ChatModule {}
