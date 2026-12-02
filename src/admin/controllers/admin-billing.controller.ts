import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { AdminGuard } from '../guards/admin.guard';
import { AdminBillingService } from '../admin-billing.service';
import { BillingInvoicesService } from '../../modules/billing/stripe/billing-invoices.service';

@ApiTags('Admin Billing')
@UseGuards(JwtAuthGuard, AdminGuard)
@ApiBearerAuth('admin-jwt')
@Controller('admin')
export class AdminBillingController {
  constructor(
    private readonly billingService: AdminBillingService,
    private readonly invoices: BillingInvoicesService,
  ) {}

  @Get('subscriptions')
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  listSubscriptions(@Query() query: PaginationQueryDto) {
    return this.billingService
      .listFamilySubscriptions(query)
      .then((data) => ({ success: true, data, message: 'Subscriptions fetched' }));
  }

  @Get('billing/invoices')
  @ApiOperation({
    summary: 'List subscription invoices',
    description:
      'Every stored invoice, newest first. The number is NY-MM-YY-XXXX: month and year of the period start, then a four-digit serial for that month. A period from 11 Dec 2026 to 11 Jan 2027 is NY-12-26-0001.',
  })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOkResponse({
    schema: {
      example: {
        success: true,
        message: 'Invoices fetched',
        data: {
          items: [
            {
              invoiceNumber: 'NY-12-26-0001',
              period: { start: '2026-12-11T00:00:00.000Z', end: '2027-01-11T00:00:00.000Z' },
              user: { id: '8f6a9c0e-4c7a-4c72-8a3d-1b3fc0f0aa11', name: 'Sara', email: 'sara@example.com' },
              subscription: {
                backendId: 'family_pro_monthly',
                title: { en: 'Family Pro', ar: 'العائلة برو' },
                interval: 'month',
                status: 'active',
              },
              billing: {
                amount: 9.99,
                currency: 'USD',
                interval: 'month',
                autoRenew: true,
                stripeCustomerId: 'cus_123',
                stripeSubscriptionId: 'sub_123',
              },
              createdAt: '2026-12-11T00:00:05.000Z',
            },
          ],
          total: 1,
          page: 1,
          limit: 20,
        },
      },
    },
  })
  listInvoices(@Query() query: PaginationQueryDto) {
    return this.invoices
      .listAll(query.page, query.limit)
      .then((data) => ({ success: true, data, message: 'Invoices fetched' }));
  }

  @Get('billing/invoices/:invoiceNumber')
  @ApiOperation({
    summary: 'One subscription invoice',
    description: 'Invoice number shape NY-MM-YY-XXXX, for example NY-12-26-0001.',
  })
  @ApiParam({ name: 'invoiceNumber', example: 'NY-12-26-0001' })
  @ApiNotFoundResponse({ description: 'Invoice not found' })
  getInvoice(@Param('invoiceNumber') invoiceNumber: string) {
    return this.invoices
      .findByNumber(invoiceNumber)
      .then((data) => ({ success: true, data, message: 'Invoice fetched' }));
  }

  @Get('billing/payments')
  @ApiQuery({ name: 'limit', required: false })
  listPayments(@Query('limit') limit?: string) {
    const n = limit ? parseInt(limit, 10) : 30;
    return this.billingService
      .listStripePayments(n)
      .then((data) => ({ success: true, data, message: 'Payments fetched' }));
  }
}
