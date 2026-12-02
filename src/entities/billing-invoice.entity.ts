import { Entity, PrimaryColumn, Column, Index, CreateDateColumn } from 'typeorm';

@Entity({ name: 'billing_invoices' })
@Index(['familyId', 'periodStart'], { unique: true })
export class BillingInvoice {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 16 })
  invoiceNumber: string;

  @Index()
  @Column({ type: 'uuid' })
  familyId: string;

  @Column({ type: 'uuid', nullable: true })
  userId?: string | null;

  @Column({ type: 'text', nullable: true })
  userName?: string | null;

  @Column({ type: 'text', nullable: true })
  userEmail?: string | null;

  @Column({ type: 'text' })
  backendPlanId: string;

  @Column({ type: 'jsonb', nullable: true })
  planTitle?: Record<string, string> | null;

  @Column({ type: 'text', nullable: true })
  billingInterval?: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  amount?: string | null;

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency?: string | null;

  @Column({ type: 'text', nullable: true })
  status?: string | null;

  @Column({ type: 'boolean', default: false })
  autoRenew: boolean;

  @Column({ type: 'timestamptz' })
  periodStart: Date;

  @Column({ type: 'timestamptz', nullable: true })
  periodEnd?: Date | null;

  @Column({ type: 'text', nullable: true })
  stripeCustomerId?: string | null;

  @Column({ type: 'text', nullable: true })
  stripeSubscriptionId?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
