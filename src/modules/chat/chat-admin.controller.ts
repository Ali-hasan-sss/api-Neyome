import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AdminGuard } from '../../admin/guards/admin.guard';
import { ApiErrorResponses } from '../../common/swagger/api';
import { ChatService } from './chat.service';
import { UpdateChatReportDto } from './dto/chat.dto';

@ApiTags('Admin Chat')
@ApiBearerAuth('admin-jwt')
@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin/chat/reports')
export class ChatAdminController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  @ApiOperation({
    summary: 'List chat abuse reports',
    description: 'Review reports of family chat messages. Mark each one reviewed or dismissed.',
  })
  @ApiOkResponse({
    schema: {
      example: {
        success: true,
        message: 'Reports fetched',
        data: [
          {
            id: '8f6a9c0e-4c7a-4c72-8a3d-1b3fc0f0aa11',
            reporterId: '11111111-1111-1111-1111-111111111111',
            reporterName: 'Parent',
            reportedUserId: '22222222-2222-2222-2222-222222222222',
            reportedUserName: 'Member',
            messageId: '33333333-3333-3333-3333-333333333333',
            messageBody: 'Abusive text',
            reason: 'Abusive message',
            status: 'pending',
            createdAt: '2026-11-13T10:00:00.000Z',
          },
        ],
      },
    },
  })
  @ApiErrorResponses()
  list() {
    return this.chat.listReports().then((data) => ({ success: true, data, message: 'Reports fetched' }));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Mark a chat report reviewed or dismissed' })
  @ApiErrorResponses()
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateChatReportDto) {
    return this.chat
      .updateReport(id, dto)
      .then((data) => ({ success: true, data, message: 'Report updated' }));
  }
}
