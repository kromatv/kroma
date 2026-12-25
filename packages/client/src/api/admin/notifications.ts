import { z } from 'zod';
import type { RequestContext } from '../../core/http';
import {
  DeliveriesView,
  Notification,
  NotificationImages,
  type SendNotificationBody,
} from '../notifications';

const Samples = z.object({ events: z.array(Notification) });
const Delivered = z.object({ delivered: z.number() });
const ImageStored = z.object({ imageUrl: z.string() });

/** The notification console: preview what the server can say, and say it. */
export function adminNotificationsApi(ctx: RequestContext) {
  return {
    /** Drawn by the server, so a preview is what Send delivers. */
    samples: () => ctx.get('/admin/notifications/samples', Samples),

    /** `delivered` counts the people reached, so not those who muted the category. */
    send: (body: SendNotificationBody) =>
      ctx.post('/admin/notifications', Delivered, { body: { target: 'me', ...body } }),

    uploadImage: (file: Blob) => ctx.upload('/admin/notifications/image', file, ImageStored),

    images: () => ctx.get('/admin/notifications/images', NotificationImages),

    /** Newest first. No device's address is in the answer. */
    deliveries: () => ctx.get('/admin/notifications/deliveries', DeliveriesView),
  };
}
