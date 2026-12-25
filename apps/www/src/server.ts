import handler from '@tanstack/react-start/server-entry';
import { paraglideMiddleware } from '#site/paraglide/server';

// Paraglide's middleware reads the locale off the URL: without it every prerendered page is
// English until it hydrates.
export default {
  fetch(request: Request): Promise<Response> {
    return paraglideMiddleware(request, () => handler.fetch(request));
  },
};
