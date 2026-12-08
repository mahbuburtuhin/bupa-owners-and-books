import type { FastifyReply, FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { formatValidationDetail, handleFrameworkError } from '../../src/plugins/errorHandler.js';

describe('formatValidationDetail', () => {
  it('prefixes each issue with where it occurred', () => {
    expect(
      formatValidationDetail(
        [
          { instancePath: '/type', message: 'Invalid option' },
          { instancePath: '/page', message: 'Expected number' },
        ],
        'querystring',
      ),
    ).toBe('querystring/type: Invalid option; querystring/page: Expected number');
  });

  it('falls back to "request" when Fastify gives no context', () => {
    expect(formatValidationDetail([{ instancePath: '', message: 'Required' }], undefined)).toBe(
      'request: Required',
    );
  });
});

describe('handleFrameworkError', () => {
  it('defaults to 400 when the framework error has no status', () => {
    const reply = {
      code: vi.fn().mockReturnThis(),
      header: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };
    const request = { id: 'req-1', url: '/x', log: { info: vi.fn() } };

    handleFrameworkError(
      new Error('unroutable'),
      request as unknown as FastifyRequest,
      reply as unknown as FastifyReply,
    );

    expect(reply.code).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({ status: 400, title: 'Bad Request', requestId: 'req-1' }),
    );
  });
});
