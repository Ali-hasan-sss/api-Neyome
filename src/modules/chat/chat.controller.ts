import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ApiErrorResponses } from '../../common/swagger/api';
import { ChatService } from './chat.service';
import { BlockUserDto, ReportChatDto, SendChatMessageDto } from './dto/chat.dto';

@ApiTags('Chat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('conversations')
  @ApiOperation({
    summary: 'List family chats',
    description:
      'People in the same family you have exchanged messages with. A person who blocked you is hidden. A person you blocked is returned with blocked: true and cannot be messaged.',
  })
  @ApiErrorResponses()
  conversations(@Request() req: any) {
    return this.chat
      .conversations(req.user.sub)
      .then((data) => ({ success: true, data, message: 'Conversations fetched' }));
  }

  @Get('messages')
  @ApiOperation({
    summary: 'Read a conversation',
    description: 'Returns 403 when the other person has blocked you, so they cannot be contacted.',
  })
  @ApiQuery({ name: 'with', required: true, format: 'uuid' })
  @ApiErrorResponses()
  messages(@Request() req: any, @Query('with', ParseUUIDPipe) withUserId: string) {
    return this.chat
      .thread(req.user.sub, withUserId)
      .then((data) => ({ success: true, data, message: 'Messages fetched' }));
  }

  @Post('messages')
  @ApiOperation({
    summary: 'Send a family message',
    description:
      'Only members of the same family can message each other. Sending fails with 403 if either person has blocked the other. The blocked person cannot message the person who blocked them.',
  })
  @ApiErrorResponses()
  send(@Request() req: any, @Body() dto: SendChatMessageDto) {
    return this.chat
      .send(req.user.sub, dto)
      .then((data) => ({ success: true, data, message: 'Message sent' }));
  }

  @Get('blocks')
  @ApiOperation({ summary: 'List people you blocked' })
  @ApiErrorResponses()
  listBlocks(@Request() req: any) {
    return this.chat
      .listBlocks(req.user.sub)
      .then((data) => ({ success: true, data, message: 'Blocks fetched' }));
  }

  @Post('blocks')
  @ApiOperation({
    summary: 'Block a family member',
    description:
      'After this, that person cannot send you messages or open the conversation. You also cannot message them until you unblock.',
  })
  @ApiErrorResponses()
  block(@Request() req: any, @Body() dto: BlockUserDto) {
    return this.chat
      .block(req.user.sub, dto)
      .then((data) => ({ success: true, data, message: 'User blocked' }));
  }

  @Delete('blocks/:userId')
  @ApiOperation({ summary: 'Unblock a family member' })
  @ApiErrorResponses()
  unblock(@Request() req: any, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.chat
      .unblock(req.user.sub, userId)
      .then((data) => ({ success: true, data, message: 'User unblocked' }));
  }

  @Post('reports')
  @ApiOperation({
    summary: 'Report a person or a message',
    description:
      'Stores an abuse report for review. Use this from the chat screen together with block. Required for App Store and Google Play user-generated content rules.',
  })
  @ApiErrorResponses()
  report(@Request() req: any, @Body() dto: ReportChatDto) {
    return this.chat
      .report(req.user.sub, dto)
      .then((data) => ({ success: true, data, message: 'Report submitted' }));
  }
}
