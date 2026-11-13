import { Entity, PrimaryColumn, Column, Index, CreateDateColumn } from 'typeorm';

@Entity({ name: 'chat_blocks' })
@Index(['blockerId', 'blockedUserId'], { unique: true })
export class ChatBlock {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  blockerId: string;

  @Index()
  @Column({ type: 'uuid' })
  blockedUserId: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
