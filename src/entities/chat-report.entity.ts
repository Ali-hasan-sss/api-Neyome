import { Entity, PrimaryColumn, Column, Index, CreateDateColumn } from 'typeorm';

@Entity({ name: 'chat_reports' })
export class ChatReport {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  reporterId: string;

  @Index()
  @Column({ type: 'uuid' })
  reportedUserId: string;

  @Column({ type: 'uuid', nullable: true })
  messageId?: string | null;

  @Column({ type: 'text' })
  reason: string;

  /** pending | reviewed | dismissed */
  @Column({ type: 'text', default: 'pending' })
  status: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
