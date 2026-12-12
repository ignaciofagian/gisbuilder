import { z } from 'zod';

/** Sign-in status and sign-in/out actions for secured content. */
export const AccountWidgetConfigSchema = z.object({
  /** Portal used by the "Sign in" button; defaults to the first portal in `auth.portals`. */
  portalUrl: z.url().optional(),
  /** Reload the page after signing out, so no secured data stays on screen. */
  reloadOnSignOut: z.boolean().default(true),
});

export type AccountWidgetConfig = z.infer<typeof AccountWidgetConfigSchema>;
