import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ArrayMaxSize,
  ArrayNotEmpty,
  MaxLength,
  MinLength,
} from 'class-validator';

export class BlockUserDto {
  @ApiProperty({ format: 'uuid', description: 'User to block. They will no longer be able to message you.' })
  @IsUUID()
  userId: string;
}

export class SendChatMessageDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  recipientId: string;

  @ApiProperty({ maxLength: 2000, example: 'Did you finish your task?' })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body: string;
}

export class ChatTypingDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  recipientId: string;

  @ApiProperty({ description: 'True while the user is typing, false when they stop.' })
  @IsBoolean()
  typing: boolean;
}

export class DeleteChatMessagesDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Ids of the caller’s own messages to delete. Up to 100.',
    example: ['f5b3d0b8-aaaa-bbbb-cccc-000000000001'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids: string[];
}

export class ReportChatDto {
  @ApiProperty({ format: 'uuid', description: 'User being reported' })
  @IsUUID()
  reportedUserId: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Message being reported, when the report is about one message' })
  @IsOptional()
  @IsUUID()
  messageId?: string;

  @ApiProperty({ maxLength: 1000, example: 'Abusive message' })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason: string;
}

export class UpdateChatReportDto {
  @ApiProperty({ enum: ['reviewed', 'dismissed'] })
  @IsIn(['reviewed', 'dismissed'])
  status: 'reviewed' | 'dismissed';
}
