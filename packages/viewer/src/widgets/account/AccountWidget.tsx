import type { AccountWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { CircleUserRoundIcon, LogInIcon, LogOutIcon } from 'lucide-react';
import { useState } from 'react';
import { MapControlButton } from '@/components/map-control';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth, type AuthSession } from '@/core/auth';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

function SessionList({ sessions }: { sessions: readonly AuthSession[] }) {
  return (
    <ul className="space-y-2">
      {sessions.map((session) => (
        <li key={session.id} className="flex items-center gap-3 rounded-md border bg-muted/40 px-3 py-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
            {session.username.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{session.username}</span>
            <span className="block truncate text-xs text-muted-foreground">{session.label}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function useAccountActions(config: AccountWidgetConfig) {
  const auth = useAuth();
  const portalUrl = config.portalUrl ?? auth.portals[0]?.url;
  return {
    ...auth,
    canSignIn: Boolean(portalUrl),
    signIn: () => void auth.signIn(portalUrl),
    signOut: async () => {
      await auth.signOut();
      if (config.reloadOnSignOut) window.location.reload();
    },
  };
}

function AccountPanel({ config }: { config: AccountWidgetConfig }) {
  const { sessions, canSignIn, signIn, signOut } = useAccountActions(config);
  const { t } = useWidgetTranslation();
  if (sessions.length === 0) {
    return (
      <div className="space-y-3 p-4 text-sm">
        <p className="text-muted-foreground">{t('guestMessage')}</p>
        {canSignIn && (
          <Button onClick={signIn}>
            <LogInIcon />
            {t('signIn')}
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-3 p-4">
      <SessionList sessions={sessions} />
      <Button variant="outline" onClick={() => void signOut()}>
        <LogOutIcon />
        {t('signOut')}
      </Button>
    </div>
  );
}

function AccountControl({ config, title }: { config: AccountWidgetConfig; title: string }) {
  const { sessions, canSignIn, signIn, signOut } = useAccountActions(config);
  const { t } = useWidgetTranslation();
  const [open, setOpen] = useState(false);
  const signedIn = sessions.length > 0;
  if (!signedIn && !canSignIn) return null;

  return (
    <>
      <MapControlButton
        label={signedIn ? t('signedInLabel', { title, username: sessions[0]?.username }) : t('signIn')}
        onClick={() => (signedIn ? setOpen(true) : signIn())}
        aria-pressed={signedIn}
      >
        {signedIn ? <CircleUserRoundIcon className="text-primary" /> : <LogInIcon />}
      </MapControlButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{t('dialogDescription')}</DialogDescription>
          </DialogHeader>
          <SessionList sessions={sessions} />
          <Button variant="outline" onClick={() => void signOut()}>
            <LogOutIcon />
            {t('signOut')}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function AccountWidget({ config, instance }: WidgetProps<AccountWidgetConfig>) {
  const { t } = useWidgetTranslation();
  return instance.placement.type === 'map-control' ? (
    <AccountControl config={config} title={instance.title ?? t('title')} />
  ) : (
    <AccountPanel config={config} />
  );
}
