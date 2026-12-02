import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { ChatBlock } from '../../entities/chat-block.entity';
import { ChatMessage } from '../../entities/chat-message.entity';
import { ChatReport } from '../../entities/chat-report.entity';
import { User } from '../../entities/user.entity';
import { BlockUserDto, ReportChatDto, SendChatMessageDto, UpdateChatReportDto } from './dto/chat.dto';
import { ChatNotifier } from './chat.notifier';

const MESSAGE_WINDOW_MS = 60_000;
const MESSAGE_WINDOW_LIMIT = 30;

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatBlock)
    private readonly blocks: Repository<ChatBlock>,
    @InjectRepository(ChatMessage)
    private readonly messages: Repository<ChatMessage>,
    @InjectRepository(ChatReport)
    private readonly reports: Repository<ChatReport>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly notifier: ChatNotifier,
  ) {}

  async block(blockerId: string, dto: BlockUserDto) {
    if (dto.userId === blockerId) {
      throw new BadRequestException('You cannot block yourself');
    }
    const [blocker, target] = await Promise.all([
      this.requireUser(blockerId),
      this.requireUser(dto.userId),
    ]);
    this.assertSameFamily(blocker, target);

    const existing = await this.blocks.findOne({
      where: { blockerId, blockedUserId: dto.userId },
    });
    if (existing) return this.presentBlock(existing, target);

    const row = this.blocks.create({
      id: crypto.randomUUID(),
      blockerId,
      blockedUserId: dto.userId,
    });
    const saved = await this.blocks.save(row);
    return this.presentBlock(saved, target);
  }

  async unblock(blockerId: string, blockedUserId: string) {
    const row = await this.blocks.findOne({ where: { blockerId, blockedUserId } });
    if (!row) throw new NotFoundException('Block not found');
    await this.blocks.delete(row.id);
    return { userId: blockedUserId };
  }

  async listBlocks(blockerId: string) {
    const rows = await this.blocks.find({
      where: { blockerId },
      order: { createdAt: 'DESC' },
    });
    const people = await this.usersByIds(rows.map((row) => row.blockedUserId));
    return rows.map((row) => this.presentBlock(row, people.get(row.blockedUserId)));
  }

  async send(senderId: string, dto: SendChatMessageDto) {
    const body = dto.body.trim();
    if (!body) throw new BadRequestException('Message is empty');
    if (dto.recipientId === senderId) {
      throw new BadRequestException('You cannot message yourself');
    }

    const [sender, recipient] = await Promise.all([
      this.requireUser(senderId),
      this.requireUser(dto.recipientId),
    ]);
    this.assertSameFamily(sender, recipient);
    await this.assertNotBlocked(senderId, dto.recipientId);
    await this.assertSendRate(senderId);

    const saved = await this.messages.save(
      this.messages.create({
        id: crypto.randomUUID(),
        familyId: sender.familyId!,
        senderId,
        recipientId: dto.recipientId,
        body,
      }),
    );
    const message = this.presentMessage(saved);
    this.notifier.message(message);
    return message;
  }

  async assertCanSignal(senderId: string, recipientId: string) {
    if (recipientId === senderId) {
      throw new BadRequestException('You cannot message yourself');
    }
    const [sender, recipient] = await Promise.all([
      this.requireUser(senderId),
      this.requireUser(recipientId),
    ]);
    this.assertSameFamily(sender, recipient);
    await this.assertNotBlocked(senderId, recipientId);
  }

  async deleteMessage(userId: string, messageId: string) {
    await this.deleteMessages(userId, [messageId]);
    return { id: messageId };
  }

  async deleteMessages(userId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    const rows = await this.messages.find({ where: { id: In(unique) } });
    if (rows.length !== unique.length) throw new NotFoundException('Message not found');
    if (rows.some((row) => row.senderId !== userId)) {
      throw new ForbiddenException('You can only delete your own messages');
    }
    const audience = rows.flatMap((row) => [row.senderId, row.recipientId]);
    await this.messages.softDelete(unique);
    this.notifier.deleted(audience, unique);
    return { ids: unique };
  }

  async thread(userId: string, withUserId: string) {
    if (userId === withUserId) throw new BadRequestException('Choose another person');
    const [me, other] = await Promise.all([this.requireUser(userId), this.requireUser(withUserId)]);
    this.assertSameFamily(me, other);

    const blockedMe = await this.blocks.findOne({
      where: { blockerId: withUserId, blockedUserId: userId },
    });
    if (blockedMe) throw new ForbiddenException('You cannot message this user');

    const iBlocked = await this.blocks.findOne({
      where: { blockerId: userId, blockedUserId: withUserId },
    });
    const rows = await this.messages
      .createQueryBuilder('message')
      .where(
        '(message.senderId = :userId AND message.recipientId = :withUserId) OR (message.senderId = :withUserId AND message.recipientId = :userId)',
        { userId, withUserId },
      )
      .orderBy('message.createdAt', 'ASC')
      .getMany();

    return {
      withUserId,
      blocked: Boolean(iBlocked),
      items: rows.map((row) => this.presentMessage(row)),
    };
  }

  async conversations(userId: string) {
    const rows = await this.messages
      .createQueryBuilder('message')
      .where('message.senderId = :userId OR message.recipientId = :userId', { userId })
      .orderBy('message.createdAt', 'DESC')
      .getMany();

    const [blockedByMe, blockedMe] = await Promise.all([
      this.blocks.find({ where: { blockerId: userId } }),
      this.blocks.find({ where: { blockedUserId: userId } }),
    ]);
    const hiddenPeers = new Set(blockedMe.map((row) => row.blockerId));
    const blockedPeers = new Set(blockedByMe.map((row) => row.blockedUserId));

    const latest = new Map<string, ChatMessage>();
    for (const row of rows) {
      const peerId = row.senderId === userId ? row.recipientId : row.senderId;
      if (hiddenPeers.has(peerId) || latest.has(peerId)) continue;
      latest.set(peerId, row);
    }

    const people = await this.usersByIds([...latest.keys()]);
    return [...latest.entries()].map(([peerId, message]) => ({
      userId: peerId,
      name: people.get(peerId)?.name ?? null,
      blocked: blockedPeers.has(peerId),
      lastMessage: this.presentMessage(message),
    }));
  }

  async report(reporterId: string, dto: ReportChatDto) {
    if (dto.reportedUserId === reporterId) {
      throw new BadRequestException('You cannot report yourself');
    }
    const [reporter, reported] = await Promise.all([
      this.requireUser(reporterId),
      this.requireUser(dto.reportedUserId),
    ]);
    this.assertSameFamily(reporter, reported);

    if (dto.messageId) {
      const message = await this.messages.findOne({ where: { id: dto.messageId } });
      if (!message) throw new NotFoundException('Message not found');
      const involved = new Set([message.senderId, message.recipientId]);
      if (!involved.has(reporterId) || !involved.has(dto.reportedUserId)) {
        throw new ForbiddenException('You can only report a message from this conversation');
      }
    }

    const saved = await this.reports.save(
      this.reports.create({
        id: crypto.randomUUID(),
        reporterId,
        reportedUserId: dto.reportedUserId,
        messageId: dto.messageId ?? null,
        reason: dto.reason.trim(),
        status: 'pending',
      }),
    );
    return { id: saved.id, status: saved.status, createdAt: saved.createdAt };
  }

  async listReports() {
    const rows = await this.reports.find({ order: { createdAt: 'DESC' }, take: 200 });
    const people = await this.usersByIds(rows.flatMap((row) => [row.reporterId, row.reportedUserId]));
    const messageIds = rows.map((row) => row.messageId).filter((id): id is string => Boolean(id));
    const messageRows = messageIds.length
      ? await this.messages.find({ where: messageIds.map((id) => ({ id })), withDeleted: true })
      : [];
    const messageById = new Map(messageRows.map((row) => [row.id, row]));

    return rows.map((row) => ({
      id: row.id,
      reporterId: row.reporterId,
      reporterName: people.get(row.reporterId)?.name ?? null,
      reportedUserId: row.reportedUserId,
      reportedUserName: people.get(row.reportedUserId)?.name ?? null,
      messageId: row.messageId ?? null,
      messageBody: row.messageId ? messageById.get(row.messageId)?.body ?? null : null,
      reason: row.reason,
      status: row.status,
      createdAt: row.createdAt,
    }));
  }

  async updateReport(id: string, dto: UpdateChatReportDto) {
    const report = await this.reports.findOne({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    report.status = dto.status;
    return this.reports.save(report);
  }

  private async assertNotBlocked(senderId: string, recipientId: string) {
    const block = await this.blocks.findOne({
      where: [
        { blockerId: recipientId, blockedUserId: senderId },
        { blockerId: senderId, blockedUserId: recipientId },
      ],
    });
    if (block) throw new ForbiddenException('You cannot message this user');
  }

  private async assertSendRate(senderId: string) {
    const recent = await this.messages.count({
      where: { senderId, createdAt: MoreThan(new Date(Date.now() - MESSAGE_WINDOW_MS)) },
    });
    if (recent >= MESSAGE_WINDOW_LIMIT) {
      throw new BadRequestException('Too many messages. Try again shortly.');
    }
  }

  private async requireUser(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private assertSameFamily(a: User, b: User) {
    if (!a.familyId || a.familyId !== b.familyId) {
      throw new ForbiddenException('You can only message people in your family');
    }
  }

  private async usersByIds(ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return new Map<string, User>();
    const rows = await this.users.find({ where: unique.map((id) => ({ id })) });
    return new Map(rows.map((user) => [user.id, user]));
  }

  private presentBlock(row: ChatBlock, user?: User) {
    return {
      userId: row.blockedUserId,
      name: user?.name ?? null,
      createdAt: row.createdAt,
    };
  }

  private presentMessage(row: ChatMessage) {
    return {
      id: row.id,
      senderId: row.senderId,
      recipientId: row.recipientId,
      body: row.body,
      createdAt: row.createdAt,
    };
  }
}
