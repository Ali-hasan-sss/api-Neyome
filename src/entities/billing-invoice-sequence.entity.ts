import { Entity, PrimaryColumn, Column } from 'typeorm';

/** One row per MM-YY. The value is the last issued serial for that subscription month. */
@Entity({ name: 'billing_invoice_sequences' })
export class BillingInvoiceSequence {
  @PrimaryColumn({ type: 'varchar', length: 5 })
  periodKey: string;

  @Column({ type: 'integer', default: 0 })
  lastValue: number;
}
