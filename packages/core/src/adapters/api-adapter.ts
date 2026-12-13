import { type APIRequestContext, request as playwrightRequest } from "playwright";
import type { ApiAdapter, ApiRequestOptions, ApiResponseSnapshot } from "../actions/types.js";
import { wrapError } from "../errors.js";
import { QakitLogger } from "../logger.js";

/**
 * Playwright-native API adapter backed by `playwright.request.newContext()` (`APIRequestContext`),
 * with structured logging and rich `QakitError` wrapping.
 */
export class PlaywrightApiAdapter implements ApiAdapter {
  private context: APIRequestContext | undefined;
  private lastResponse: ApiResponseSnapshot | undefined;

  constructor(
    private readonly baseUrl: string,
    private readonly logger: QakitLogger = new QakitLogger("silent"),
  ) {}

  private async ensureContext(): Promise<APIRequestContext> {
    if (!this.context) {
      this.context = await playwrightRequest.newContext({
        baseURL: this.baseUrl,
      });
    }
    return this.context;
  }

  async request(options: ApiRequestOptions): Promise<ApiResponseSnapshot> {
    this.logger.debug(`api.request ${options.method} ${options.url}`);
    try {
      const needsCustomCtx =
        options.ignoreHTTPSErrors !== undefined ||
        (options.clientCertificates && options.clientCertificates.length > 0);
      const customCtx = needsCustomCtx
        ? await playwrightRequest.newContext({
            baseURL: this.baseUrl,
            ignoreHTTPSErrors: options.ignoreHTTPSErrors,
            clientCertificates: options.clientCertificates,
          })
        : undefined;
      try {
        const apiCtx = customCtx ?? (await this.ensureContext());
        const res = await apiCtx.fetch(options.url, {
          method: options.method,
          headers: options.headers,
          params: options.params,
          data: options.body,
          form: options.form,
          multipart: options.multipart,
          timeout: options.timeoutMs,
          maxRedirects: options.maxRedirects,
          failOnStatusCode: options.failOnStatusCode,
        });

        const rawText = await res.text();
        const respHeaders = res.headers();
        const contentType = respHeaders["content-type"] ?? "";
        let parsedBody: unknown = rawText;

        if (contentType.includes("application/json") && rawText.trim().length > 0) {
          try {
            parsedBody = JSON.parse(rawText);
          } catch {
            parsedBody = rawText;
          }
        }

        this.lastResponse = {
          status: res.status(),
          headers: respHeaders,
          body: parsedBody,
          rawText,
        };
        this.logger.debug(`api.request completed`, { status: this.lastResponse.status });
        return this.lastResponse;
      } finally {
        if (customCtx) await customCtx.dispose();
      }
    } catch (err) {
      const wrapped = wrapError(err, {
        code: "API_ACTION_ERROR",
        actionId: "api.request",
        hint: `Verify ${options.method} ${options.url} is reachable from baseUrl "${this.baseUrl}".`,
      });
      this.logger.error(`api.request failed`, { code: wrapped.code, url: options.url });
      throw wrapped;
    }
  }

  getLastResponse(): ApiResponseSnapshot | undefined {
    return this.lastResponse;
  }

  async dispose(): Promise<void> {
    if (this.context) {
      await this.context.dispose();
      this.context = undefined;
    }
  }
}
