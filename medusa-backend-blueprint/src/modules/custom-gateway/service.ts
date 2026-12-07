import {
  AbstractPaymentProvider,
  MedusaError,
  PaymentActions,
  PaymentSessionStatus,
} from '@medusajs/framework/utils';
import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from '@medusajs/framework/types';

export interface CustomGatewayOptions {
  merchantId?: string;
  callbackUrl?: string;
  sandbox?: boolean;
}

class CustomGatewayProviderService extends AbstractPaymentProvider<CustomGatewayOptions> {
  static identifier = 'custom-gateway';

  protected readonly options_: CustomGatewayOptions;

  constructor(container: Record<string, unknown>, options: CustomGatewayOptions) {
    super(container, options);
    this.options_ = options;
  }

  static validateOptions(options: Record<string, unknown>): void {
    if (options.sandbox === false && !options.merchantId) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        'PAYMENT_GATEWAY_MERCHANT_ID is required when sandbox mode is disabled.'
      );
    }
  }

  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    const isSandbox = this.options_.sandbox !== false;
    if (!isSandbox) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        'Live gateway integration must be connected using the official gateway API before enabling production mode.'
      );
    }

    const sessionId = `cgw_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    return {
      id: sessionId,
      data: {
        id: sessionId,
        amount: input.amount,
        currency_code: input.currency_code,
        sandbox: true,
        callback_url: this.options_.callbackUrl || '',
      },
    };
  }

  async updatePayment(input: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    return {
      data: {
        ...(input.data ?? {}),
        amount: input.amount,
        currency_code: input.currency_code,
      },
    };
  }

  async authorizePayment(input: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const isSandbox = this.options_.sandbox !== false;
    if (!isSandbox) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        'Server-side gateway verification must be implemented against the official provider API.'
      );
    }

    return {
      status: PaymentSessionStatus.AUTHORIZED,
      data: {
        ...(input.data ?? {}),
        authorized_at: new Date().toISOString(),
      },
    };
  }

  async capturePayment(input: CapturePaymentInput): Promise<CapturePaymentOutput> {
    return {
      data: {
        ...(input.data ?? {}),
        captured_at: new Date().toISOString(),
      },
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentOutput> {
    return {
      data: {
        ...(input.data ?? {}),
        refunded_amount: input.amount,
        refunded_at: new Date().toISOString(),
      },
    };
  }

  async cancelPayment(input: CancelPaymentInput): Promise<CancelPaymentOutput> {
    return {
      data: {
        ...(input.data ?? {}),
        canceled_at: new Date().toISOString(),
      },
    };
  }

  async deletePayment(input: DeletePaymentInput): Promise<DeletePaymentOutput> {
    return {
      data: input.data ?? {},
    };
  }

  async getPaymentStatus(input: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    const data = input.data ?? {};
    if (data.captured_at) {
      return { status: PaymentSessionStatus.CAPTURED };
    }
    if (data.authorized_at) {
      return { status: PaymentSessionStatus.AUTHORIZED };
    }
    if (data.canceled_at) {
      return { status: PaymentSessionStatus.CANCELED };
    }
    return { status: PaymentSessionStatus.PENDING };
  }

  async retrievePayment(input: RetrievePaymentInput): Promise<RetrievePaymentOutput> {
    return {
      data: input.data ?? {},
    };
  }

  async getWebhookActionAndData(
    payload: ProviderWebhookPayload['payload']
  ): Promise<WebhookActionResult> {
    const data = (payload.data ?? {}) as Record<string, unknown>;
    const sessionId = typeof data.session_id === 'string' ? data.session_id : '';
    const amount = Number(data.amount ?? 0);

    if (!sessionId || !Number.isFinite(amount)) {
      return { action: PaymentActions.NOT_SUPPORTED };
    }

    return {
      action: PaymentActions.NOT_SUPPORTED,
      data: {
        session_id: sessionId,
        amount,
      },
    };
  }
}

export default CustomGatewayProviderService;
