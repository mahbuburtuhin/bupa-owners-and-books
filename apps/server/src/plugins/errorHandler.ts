import { STATUS_CODES } from 'node:http';
import { ProblemDetailsSchema, type ProblemDetails } from '@bupa/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';
import { AppError } from '../errors.js';

export const PROBLEM_CONTENT_TYPE = 'application/problem+json; charset=utf-8';

/**
 * Problem types specific to this API. Generic HTTP errors (404, 429, 500, …) use
 * `about:blank`, as RFC 9457 recommends when there is nothing to add beyond the status code.
 */
export const problemType = (slug: string) => `/problems/${slug}`;

/** OpenAPI response entry for an RFC 9457 error, for use in route schemas. */
export const problemResponse = (description: string) => ({
  description,
  content: { 'application/problem+json': { schema: ProblemDetailsSchema } },
});

interface Problem {
  status: number;
  type?: string;
  title?: string;
  detail?: string;
}

function sendProblem(
  request: FastifyRequest,
  reply: FastifyReply,
  { status, type = 'about:blank', title, detail }: Problem,
) {
  const body: ProblemDetails = {
    type,
    title: title ?? STATUS_CODES[status] ?? 'Error',
    status,
    ...(detail !== undefined && { detail }),
    instance: request.url,
    requestId: request.id,
  };
  return (
    reply
      .code(status)
      .header('content-type', PROBLEM_CONTENT_TYPE)
      .header('cache-control', 'no-store')
      // Set here too: framework errors are answered before the onRequest hook runs.
      .header('x-request-id', request.id)
      .send(body)
  );
}

/**
 * Fastify's `frameworkErrors` option: errors raised before routing (e.g. a malformed URL)
 * bypass the error handler, so they are converted to Problem Details here.
 */
export function handleFrameworkError(error: Error, request: FastifyRequest, reply: FastifyReply) {
  request.log.info({ err: error }, 'Request rejected before routing');
  return sendProblem(request, reply, { status: statusCodeOf(error) ?? 400 });
}

/** One `where/path: message` entry per validation issue, e.g. `querystring/type: …`. */
export function formatValidationDetail(
  issues: readonly { instancePath: string; message?: string }[],
  context: string | undefined,
): string {
  return issues
    .map((issue) => `${context ?? 'request'}${issue.instancePath}: ${issue.message}`)
    .join('; ');
}

function statusCodeOf(error: object): number | undefined {
  const statusCode: unknown = 'statusCode' in error ? error.statusCode : undefined;
  return typeof statusCode === 'number' ? statusCode : undefined;
}

/**
 * Every error response is RFC 9457 Problem Details (`application/problem+json`), carries the
 * request ID, and is never cached. Unexpected errors become a generic 500: internal messages
 * and stack traces are logged, never returned.
 */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    // Anything can be thrown in JavaScript. Handle non-objects first: the checks below use
    // the `in` operator, which throws on primitives and would crash this handler.
    const thrown: unknown = error;
    if (typeof thrown !== 'object' || thrown === null) {
      request.log.error({ thrown }, 'Unexpected non-error value thrown');
      return sendProblem(request, reply, { status: 500 });
    }

    if (hasZodFastifySchemaValidationErrors(error)) {
      const detail = formatValidationDetail(error.validation, error.validationContext);
      request.log.info({ validation: detail }, 'Request validation failed');
      return sendProblem(request, reply, {
        status: 400,
        type: problemType('validation-error'),
        title: 'Invalid request',
        detail,
      });
    }

    if (error instanceof AppError) {
      request.log.error({ err: error }, 'Request failed');
      return sendProblem(request, reply, {
        status: error.statusCode,
        type: problemType(error.problemType),
        title: error.title,
      });
    }

    const status = statusCodeOf(thrown);
    if (
      !isResponseSerializationError(error) &&
      status !== undefined &&
      status >= 400 &&
      status < 500
    ) {
      // Framework-generated client errors (rate limit, malformed request, …).
      request.log.info({ err: error }, 'Request rejected');
      return sendProblem(request, reply, { status });
    }

    request.log.error({ err: error }, 'Unexpected error');
    return sendProblem(request, reply, { status: 500 });
  });

  // Rate-limit unknown routes too, so they can't be used to probe the server cheaply.
  app.setNotFoundHandler({ preHandler: app.rateLimit() }, (request, reply) =>
    sendProblem(request, reply, {
      status: 404,
      detail: `No route for ${request.method} ${request.url.split('?')[0]}`,
    }),
  );
}
