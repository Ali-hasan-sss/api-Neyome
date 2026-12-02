import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Family } from '../../../entities/family.entity';
import { User } from '../../../entities/user.entity';
import { BillingInvoice } from '../../../entities/billing-invoice.entity';
import { BillingInvoiceSequence } from '../../../entities/billing-invoice-sequence.entity';
import { SubscriptionPlansModule } from '../../subscription-plans/subscription-plans.module';
import { StripeBillingController } from './stripe-billing.controller';
import { StripeWebhookController } from './stripe-webhook.controller';
import { StripeBillingService } from './stripe-billing.service';
import { BillingInvoicesService } from './billing-invoices.service';

@Module({
  imports: [TypeOrmModule.forFeature([Family, User, BillingInvoice, BillingInvoiceSequence]), SubscriptionPlansModule],
  controllers: [StripeBillingController, StripeWebhookController],
  providers: [StripeBillingService, BillingInvoicesService],
  exports: [StripeBillingService, BillingInvoicesService],
})
export class StripeBillingModule {}
