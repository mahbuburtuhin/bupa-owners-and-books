/**
 * zod v4 probes for `new Function` to compile faster parsers, and does it when object schemas
 * are **created**. The app's CSP forbids eval, so the probe would be blocked and reported as a
 * CSP violation. Turning JIT off skips the probe, and parsing this payload is fast without it.
 *
 * This must run before any schema is created, so it is imported first in `booksApi.ts`
 * (ES modules evaluate imports in order).
 */
import { z } from 'zod';

z.config({ jitless: true });
