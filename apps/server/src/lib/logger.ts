/**
 * The logging surface the application code depends on. Pino (and therefore Fastify's
 * `request.log`) satisfies it structurally, so modules such as the upstream client need no
 * dependency on the web framework, and tests can pass simple spies.
 */
export interface Logger {
  debug(context: object, message: string): void;
  info(context: object, message: string): void;
  warn(context: object, message: string): void;
  error(context: object, message: string): void;
}
