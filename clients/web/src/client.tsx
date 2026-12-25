import { RouterProvider } from '@tanstack/react-router';
import { hydrateStart } from '@tanstack/react-start/client';
import { StrictMode, startTransition } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { prepareSignIn } from '#web/app/sign-in-ahead';
import { nextTask } from '#web/shared/lib/device/next-task';

async function open(): Promise<void> {
  await nextTask();
  const router = await hydrateStart();
  await nextTask();
  await prepareSignIn(router);
  await nextTask();
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <RouterProvider router={router} />
      </StrictMode>,
    );
  });
}

void open();
