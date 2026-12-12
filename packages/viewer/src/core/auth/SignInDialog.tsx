import { KeyRoundIcon, LoaderCircleIcon, LogInIcon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCoreTranslation } from '@/core/i18n';
import { errorMessage } from '@/lib/async';
import { SignInError, type SignInActions, type SignInErrorCode, type SignInTarget } from './auth-manager';

const ERROR_KEYS: Record<SignInErrorCode, string> = {
  windowBlocked: 'auth.signIn.errors.windowBlocked',
  insecureTokenService: 'auth.signIn.errors.insecureTokenService',
  invalidCredentials: 'auth.signIn.errors.invalidCredentials',
};

export interface SignInDialogProps {
  target: SignInTarget;
  actions: SignInActions;
  onDone: (signedIn: boolean) => void;
}

/** Asks the user to sign in to a portal (OAuth or built-in account) or a stand-alone server. */
export function SignInDialog({ target, actions, onDone }: SignInDialogProps) {
  const { t } = useCoreTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const usernameId = useId();
  const passwordId = useId();
  const useOAuth = target.kind === 'portal' && Boolean(target.clientId);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone(true);
    } catch (reason) {
      setError(reason instanceof SignInError ? t(ERROR_KEYS[reason.code]) : errorMessage(reason));
      setBusy(false);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    void run(() => actions.password(username.trim(), password));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onDone(false)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRoundIcon className="size-4 text-primary" />
            {t('auth.signIn.title', { label: target.label })}
          </DialogTitle>
          <DialogDescription>{t('auth.signIn.description')}</DialogDescription>
        </DialogHeader>

        {useOAuth ? (
          <Button className="w-full" disabled={busy} onClick={() => void run(actions.oauth)}>
            {busy ? <LoaderCircleIcon className="animate-spin" /> : <LogInIcon />}
            {t('auth.signIn.continueWith', { label: target.label })}
          </Button>
        ) : (
          <form id="sign-in-form" className="space-y-3" onSubmit={submit}>
            <div className="space-y-1.5">
              <Label htmlFor={usernameId}>{t('auth.signIn.username')}</Label>
              <Input
                id={usernameId}
                autoComplete="username"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={passwordId}>{t('auth.signIn.password')}</Label>
              <Input
                id={passwordId}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          </form>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={() => onDone(false)}>
            {t('auth.signIn.cancel')}
          </Button>
          {!useOAuth && (
            <Button type="submit" form="sign-in-form" disabled={busy}>
              {busy && <LoaderCircleIcon className="animate-spin" />}
              {t('auth.signIn.submit')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
