import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { BillingInvoice } from '../../../entities/billing-invoice.entity';
import { Family } from '../../../entities/family.entity';
import { User } from '../../../entities/user.entity';
import { FamilyPlanState, isPaidActivePlan } from './family-plan.types';
import { SubscriptionPlansService } from '../../subscription-plans/subscription-plans.service';
import { resolvePlanPrices } from './plan-prices';

export type BillingInvoiceView = {
  invoiceNumber: string;
  period: { start: string; end: string | null };
  user: { id: string | null; name: string | null; email: string | null };
  subscription: {
    backendId: string;
    title: Record<string, string> | null;
    interval: string | null;
    status: string | null;
  };
  billing: {
    amount: number | null;
    currency: string | null;
    interval: string | null;
    autoRenew: boolean;
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
  };
  createdAt: string;
};

@Injectable()
export class BillingInvoicesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(BillingInvoice)
    private readonly invoices: Repository<BillingInvoice>,
    @InjectRepository(Family)
    private readonly families: Repository<Family>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly plans: SubscriptionPlansService,
  ) {}

  async listForFamily(familyId: string): Promise<BillingInvoiceView[]> {
    const family = await this.requireFamily(familyId);
    await this.ensureForFamily(family);
    const rows = await this.invoices.find({
      where: { familyId },
      order: { periodStart: 'DESC' },
    });
    return rows.map((row) => this.present(row));
  }

  /** Invoice for the family's current paid period. Null when the plan is free or has no period. */
  async forCurrentSubscription(familyId: string): Promise<BillingInvoiceView | null> {
    const family = await this.requireFamily(familyId);
    const row = await this.ensureForFamily(family);
    return row ? this.present(row) : null;
  }

  async forFamilyByNumber(familyId: string, invoiceNumber: string): Promise<BillingInvoiceView> {
    this.assertInvoiceNumber(invoiceNumber);
    const row = await this.invoices.findOne({ where: { familyId, invoiceNumber } });
    if (!row) throw new NotFoundException('Invoice not found');
    return this.present(row);
  }

  async findByNumber(invoiceNumber: string): Promise<BillingInvoiceView> {
    this.assertInvoiceNumber(invoiceNumber);
    const row = await this.invoices.findOne({ where: { invoiceNumber } });
    if (!row) throw new NotFoundException('Invoice not found');
    return this.present(row);
  }

  async listAll(page = 1, limit = 20): Promise<{ items: BillingInvoiceView[]; total: number; page: number; limit: number }> {
    const take = Math.min(Math.max(limit, 1), 100);
    const current = Math.max(page, 1);
    const [rows, total] = await this.invoices.findAndCount({
      order: { createdAt: 'DESC' },
      take,
      skip: (current - 1) * take,
    });
    return { items: rows.map((row) => this.present(row)), total, page: current, limit: take };
  }

  /** Creates the invoice for the family's current paid period when one does not exist yet. */
  async ensureForFamily(family: Family): Promise<BillingInvoice | null> {
    const plan = (family.plan ?? {}) as FamilyPlanState;
    if (!isPaidActivePlan(plan) || !plan.currentPeriodStart) return null;

    const periodStart = new Date(plan.currentPeriodStart);
    if (Number.isNaN(periodStart.getTime())) return null;
    const periodEnd = plan.currentPeriodEnd ? new Date(plan.currentPeriodEnd) : null;

    const existing = await this.invoices.findOne({ where: { familyId: family.id, periodStart } });
    if (existing) return existing;

    const ownerId = family.ownerId || family.creatorId || null;
    const owner = ownerId ? await this.users.findOne({ where: { id: ownerId } }) : null;
    const catalog = await this.plans.findByBackendId(plan.backendId);
    const prices = catalog ? resolvePlanPrices(catalog) : { monthly: null, yearly: null };
    const interval = plan.billingInterval ?? null;
    const amount = interval === 'year' ? prices.yearly : interval === 'month' ? prices.monthly : prices.monthly ?? prices.yearly;
    const title = catalog?.title && typeof catalog.title === 'object' ? (catalog.title as Record<string, string>) : null;

    const { mm, yy } = monthYear(periodStart);
    const periodKey = `${mm}-${yy}`;

    try {
      return await this.dataSource.transaction(async (manager) => {
        const again = await manager.getRepository(BillingInvoice).findOne({
          where: { familyId: family.id, periodStart },
        });
        if (again) return again;

        const serial = await this.nextSerial(manager, periodKey);
        const invoiceNumber = `NY-${mm}-${yy}-${String(serial).padStart(4, '0')}`;
        const row = manager.getRepository(BillingInvoice).create({
          id: crypto.randomUUID(),
          invoiceNumber,
          familyId: family.id,
          userId: owner?.id ?? ownerId,
          userName: owner?.name ?? null,
          userEmail: owner?.email ?? null,
          backendPlanId: plan.backendId,
          planTitle: title,
          billingInterval: interval,
          amount: amount == null ? null : amount.toFixed(2),
          currency: catalog?.currency ?? 'USD',
          status: plan.status ?? 'active',
          autoRenew: plan.autoRenew ?? false,
          periodStart,
          periodEnd: periodEnd && !Number.isNaN(periodEnd.getTime()) ? periodEnd : null,
          stripeCustomerId: plan.stripeCustomerId ?? null,
          stripeSubscriptionId: plan.stripeSubscriptionId ?? null,
        });
        return manager.getRepository(BillingInvoice).save(row);
      });
    } catch (err: any) {
      if (err?.code !== '23505') throw err;
      const winner = await this.invoices.findOne({ where: { familyId: family.id, periodStart } });
      if (winner) return winner;
      throw err;
    }
  }

  private async nextSerial(manager: EntityManager, periodKey: string): Promise<number> {
    const rows = await manager.query(
      `INSERT INTO billing_invoice_sequences ("periodKey", "lastValue")
       VALUES ($1, 1)
       ON CONFLICT ("periodKey") DO UPDATE
       SET "lastValue" = billing_invoice_sequences."lastValue" + 1
       RETURNING "lastValue"`,
      [periodKey],
    );
    const value = Number(rows?.[0]?.lastValue);
    if (!Number.isInteger(value) || value < 1) {
      throw new BadRequestException('Could not allocate an invoice number');
    }
    if (value > 9999) {
      throw new BadRequestException('Invoice sequence for this period is exhausted');
    }
    return value;
  }

  private async requireFamily(familyId: string): Promise<Family> {
    const family = await this.families.findOne({ where: { id: familyId } });
    if (!family) throw new NotFoundException('Family not found');
    return family;
  }

  private assertInvoiceNumber(invoiceNumber: string) {
    if (!/^NY-\d{2}-\d{2}-\d{4}$/.test(invoiceNumber)) {
      throw new BadRequestException('Invoice number must look like NY-12-26-0001');
    }
  }

  private present(row: BillingInvoice): BillingInvoiceView {
    const amount = row.amount == null || row.amount === '' ? null : Number(row.amount);
    return {
      invoiceNumber: row.invoiceNumber,
      period: {
        start: row.periodStart.toISOString(),
        end: row.periodEnd ? row.periodEnd.toISOString() : null,
      },
      user: {
        id: row.userId ?? null,
        name: row.userName ?? null,
        email: row.userEmail ?? null,
      },
      subscription: {
        backendId: row.backendPlanId,
        title: row.planTitle ?? null,
        interval: row.billingInterval ?? null,
        status: row.status ?? null,
      },
      billing: {
        amount: amount != null && Number.isFinite(amount) ? amount : null,
        currency: row.currency ?? null,
        interval: row.billingInterval ?? null,
        autoRenew: row.autoRenew,
        stripeCustomerId: row.stripeCustomerId ?? null,
        stripeSubscriptionId: row.stripeSubscriptionId ?? null,
      },
      createdAt: row.createdAt.toISOString(),
    };
  }
}

function monthYear(date: Date): { mm: string; yy: string } {
  return {
    mm: String(date.getUTCMonth() + 1).padStart(2, '0'),
    yy: String(date.getUTCFullYear()).slice(-2),
  };
}
