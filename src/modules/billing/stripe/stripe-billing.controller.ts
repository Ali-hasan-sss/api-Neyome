import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/jwt-auth.guard';
import { ParentGuard } from '../../../auth/parent.guard';
import { CreateCheckoutSessionDto, SetAutoRenewDto } from './dto/billing.dto';
import { StripeBillingService } from './stripe-billing.service';
import { BillingInvoicesService } from './billing-invoices.service';

@ApiTags('Billing')
@ApiBearerAuth()
@Controller('billing/stripe')
export class StripeBillingController {
  constructor(
    private readonly stripeBillingService: StripeBillingService,
    private readonly billingInvoices: BillingInvoicesService,
  ) {}

  @Get('subscription')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Get active subscription',
    description: `
Returns the authenticated user's **family active subscription** for the mobile app.

Includes plan catalog details, Stripe status, auto-renew flag, and billing period dates
synced from Stripe (\`currentPeriodStart\` / \`currentPeriodEnd\` / \`renewsAt\`).

- Works for parent and family members (any JWT user with a family).
- Pass \`refresh=false\` to skip a live Stripe refresh and read DB only.
    `,
  })
  @ApiQuery({
    name: 'refresh',
    required: false,
    type: Boolean,
    description: 'Refresh period dates from Stripe (default: true)',
  })
  @ApiOkResponse({
    description: 'Active subscription for the user family',
    schema: {
      example: {
        success: true,
        message: 'Active subscription fetched',
        data: {
          familyId: 'b1111111-2222-3333-4444-555555555555',
          backendId: 'family_pro_monthly',
          status: 'active',
          isActive: true,
          autoRenew: true,
          cancelAtPeriodEnd: false,
          currentPeriodStart: '2026-07-19T10:00:00.000Z',
          currentPeriodEnd: '2026-08-19T10:00:00.000Z',
          renewsAt: '2026-08-19T10:00:00.000Z',
          endsAt: null,
          stripeCustomerId: 'cus_123',
          stripeSubscriptionId: 'sub_123',
          assignedByAdmin: false,
          updatedAt: '2026-07-19T10:05:00.000Z',
          plan: {
            id: '550e8400-e29b-41d4-a716-446655440000',
            title: { en: 'Family Pro', ar: 'العائلة برو' },
            price: 9.99,
            currency: 'USD',
            periodShort: { en: '/month', ar: '/شهر' },
            limits: { familyMembers: 10 },
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  async getActiveSubscription(@Request() req: any, @Query('refresh') refresh?: string) {
    const familyId = req.user.familyId;
    if (!familyId) {
      return {
        success: true,
        data: null,
        message: 'User has no family',
      };
    }

    const refreshFromStripe = refresh === undefined ? true : refresh !== 'false' && refresh !== '0';
    const data = await this.stripeBillingService.getActiveSubscription(familyId, {
      refreshFromStripe,
    });

    return { success: true, data, message: 'Active subscription fetched' };
  }

  @Get('subscription/invoice')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Invoice for the current subscription',
    description: `
Returns the single invoice for the family's current paid period, creating it when it does not exist yet.

Use this on the subscription screen. \`data\` is \`null\` when the family is on the free plan or the period has not started.
The number follows the period start: a subscription from 11 Dec 2026 to 11 Jan 2027 is \`NY-12-26-0001\`.
    `,
  })
  @ApiOkResponse({
    schema: {
      example: {
        success: true,
        message: 'Subscription invoice fetched',
        data: {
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
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  async currentSubscriptionInvoice(@Request() req: any) {
    const familyId = req.user.familyId;
    if (!familyId) {
      return { success: true, data: null, message: 'User has no family' };
    }
    const data = await this.billingInvoices.forCurrentSubscription(familyId);
    return { success: true, data, message: 'Subscription invoice fetched' };
  }

  @Get('invoices/:invoiceNumber')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'One invoice by its number',
    description:
      'Returns one invoice that belongs to the caller’s family. The number is NY-MM-YY-XXXX, for example NY-12-26-0001. Another family’s number returns 404.',
  })
  @ApiParam({ name: 'invoiceNumber', example: 'NY-12-26-0001' })
  @ApiOkResponse({ description: 'Same invoice object as GET /billing/stripe/subscription/invoice' })
  @ApiNotFoundResponse({ description: 'Invoice not found' })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  async getInvoice(@Request() req: any, @Param('invoiceNumber') invoiceNumber: string) {
    const familyId = req.user.familyId;
    if (!familyId) {
      return { success: true, data: null, message: 'User has no family' };
    }
    const data = await this.billingInvoices.forFamilyByNumber(familyId, invoiceNumber);
    return { success: true, data, message: 'Invoice fetched' };
  }

  @Get('invoices')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'List subscription invoices for the family',
    description: `
One invoice is issued for each paid subscription period.

The number is \`NY-MM-YY-XXXX\`. \`MM\` and \`YY\` are the month and year of the period start.
A subscription from 11 Dec 2026 to 11 Jan 2027 is \`NY-12-26-0001\`. The last four digits increase
for every invoice in that month so two subscribers never share a number.

Returns the period, the account owner name and email, the plan, and the billing details.
    `,
  })
  @ApiOkResponse({
    schema: {
      example: {
        success: true,
        message: 'Invoices fetched',
        data: [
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
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  async listInvoices(@Request() req: any) {
    const familyId = req.user.familyId;
    if (!familyId) {
      return { success: true, data: [], message: 'User has no family' };
    }
    const data = await this.billingInvoices.listForFamily(familyId);
    return { success: true, data, message: 'Invoices fetched' };
  }

  @Patch('subscription/auto-renew')
  @UseGuards(JwtAuthGuard, ParentGuard)
  @ApiOperation({
    summary: 'Enable / disable auto-renewal',
    description: `
Mobile endpoint for the **family owner** to toggle automatic plan renewal. A co-parent (\`isParent: true\` but not \`ownerId\`) receives **403**.

- \`autoRenew: true\` → Stripe renews at \`currentPeriodEnd\` (same Stripe billing instant).
- \`autoRenew: false\` → subscription stays active until \`currentPeriodEnd\`, then ends (no further charge).

Requires an existing active Stripe subscription. Returns the updated subscription object.
    `,
  })
  @ApiBody({ type: SetAutoRenewDto })
  @ApiOkResponse({
    description: 'Auto-renew flag updated; returns full subscription payload',
    schema: {
      example: {
        success: true,
        message: 'Auto-renew enabled',
        data: {
          familyId: 'b1111111-2222-3333-4444-555555555555',
          backendId: 'family_pro_monthly',
          status: 'active',
          isActive: true,
          autoRenew: true,
          cancelAtPeriodEnd: false,
          currentPeriodEnd: '2026-08-19T10:00:00.000Z',
          renewsAt: '2026-08-19T10:00:00.000Z',
          endsAt: null,
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  @ApiForbiddenResponse({ description: 'Not the family owner' })
  @ApiBadRequestResponse({ description: 'No active Stripe subscription, or invalid body' })
  async setAutoRenew(@Request() req: any, @Body() body: SetAutoRenewDto) {
    if (typeof body?.autoRenew !== 'boolean') {
      throw new BadRequestException('autoRenew (boolean) is required');
    }

    await this.stripeBillingService.assertSubscriptionOwner(req.user.familyId, req.user.sub);
    const data = await this.stripeBillingService.setAutoRenew(req.user.familyId, body.autoRenew);
    return {
      success: true,
      data,
      message: body.autoRenew ? 'Auto-renew enabled' : 'Auto-renew disabled; ends at period end',
    };
  }

  @Post('checkout-session')
  @UseGuards(JwtAuthGuard, ParentGuard)
  @ApiOperation({
    summary: 'Create Stripe checkout session',
    description: `
Creates a Stripe Checkout Session (subscription mode) for the family **owner** only. A co-parent receives **403**.

- Only **one** active paid subscription per family is allowed (409 if already subscribed).
- \`interval\` selects the monthly or yearly Stripe price on that plan.
- After payment, webhooks copy \`current_period_start\` / \`current_period_end\` from Stripe. The server does not invent a different day count.
- The app can reload the family with \`GET /families/:id\`.
- Open \`data.url\` in the mobile browser / WebView to complete payment.
- Send header \`x-api-key\` in addition to the bearer token.
    `,
  })
  @ApiBody({ type: CreateCheckoutSessionDto })
  @ApiOkResponse({
    description: 'Checkout session created — open the returned URL',
    schema: {
      example: {
        success: true,
        message: 'Stripe checkout session created',
        data: {
          url: 'https://checkout.stripe.com/c/pay/cs_test_123',
          sessionId: 'cs_test_123',
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  @ApiForbiddenResponse({ description: 'Not the family owner' })
  @ApiBadRequestResponse({ description: 'Invalid plan or Stripe not configured' })
  @ApiConflictResponse({ description: 'Family already has an active subscription' })
  async createCheckoutSession(@Request() req: any, @Body() body: CreateCheckoutSessionDto) {
    const familyId = req.user.familyId;
    await this.stripeBillingService.assertSubscriptionOwner(familyId, req.user.sub);
    const data = await this.stripeBillingService.createCheckoutSession({
      familyId,
      backendPlanId: body.backendPlanId,
      interval: body.interval,
      successUrl: body.successUrl,
      cancelUrl: body.cancelUrl,
    });

    return { success: true, data, message: 'Stripe checkout session created' };
  }
}
