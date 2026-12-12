import { createRoot, type Root } from 'react-dom/client';
import { activeViewerI18n } from '../i18n/active';
import { ViewerI18nProvider } from '../i18n/react';
import type { SignInActions, SignInPrompt, SignInTarget } from './auth-manager';
import { SignInDialog } from './SignInDialog';

/**
 * Sign-in prompt rendered in its own React root, so the network layer can ask
 * for credentials from anywhere (layer loading, widgets) without depending on
 * the layout theme. Requests are shown one at a time. The dialog uses the
 * language of the active viewer (English when none is mounted).
 */
export function createDialogPrompt(): SignInPrompt {
  let root: Root | null = null;
  let queue = Promise.resolve();

  const show = (target: SignInTarget, actions: SignInActions): Promise<boolean> =>
    new Promise((resolve) => {
      if (!root) {
        const container = document.createElement('div');
        container.dataset.authPrompt = '';
        document.body.append(container);
        root = createRoot(container);
      }
      const done = (signedIn: boolean): void => {
        root?.render(null);
        resolve(signedIn);
      };
      const dialog = <SignInDialog key={target.id} target={target} actions={actions} onDone={done} />;
      const i18n = activeViewerI18n();
      root.render(i18n ? <ViewerI18nProvider i18n={i18n}>{dialog}</ViewerI18nProvider> : dialog);
    });

  return {
    request(target, actions) {
      const result = queue.then(() => show(target, actions));
      queue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
}
