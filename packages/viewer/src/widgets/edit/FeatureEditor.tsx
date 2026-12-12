import { LoaderCircleIcon, RotateCcwIcon, SaveIcon, Trash2Icon, Undo2Icon } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useWidgetTranslation } from '@/core/i18n';
import type { EditSession, EditSessionState } from './edit-session';
import type { EditTarget } from './edit-targets';
import { describeError } from './errors';
import { FeatureForm } from './FeatureForm';
import type { AttributeValues } from './form-schema';
import type { FeatureKey } from './geojson-edits';
import type { FeatureTemplate } from './templates';

export type EditingFeature =
  | { kind: 'new'; template: FeatureTemplate; attributes: Readonly<Record<string, unknown>> }
  | { kind: 'existing'; key: FeatureKey; attributes: Readonly<Record<string, unknown>> };

export interface FeatureEditorProps {
  target: EditTarget;
  editing: EditingFeature;
  session: EditSession;
  sketch: EditSessionState;
  toolbarVisible: boolean;
  onDone: () => void;
}

/** Geometry toolbar, attribute form and save/delete actions of the feature being edited. */
export function FeatureEditor({
  target,
  editing,
  session,
  sketch,
  toolbarVisible,
  onDone,
}: FeatureEditorProps) {
  const formId = useId();
  const { t } = useWidgetTranslation();
  const [busy, setBusy] = useState<'saving' | 'deleting' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isNew = editing.kind === 'new';
  const canSave = isNew ? target.permissions.create : target.permissions.update;
  const canDelete = !isNew && target.permissions.delete;

  const save = async (attributes: AttributeValues): Promise<void> => {
    const geometry = session.geometry();
    if (!geometry) {
      toast.error(t('editor.finishDrawing'));
      return;
    }
    setBusy('saving');
    try {
      await target.save({
        ...(editing.kind === 'existing' ? { key: editing.key } : {}),
        geometry,
        attributes,
      });
      toast.success(isNew ? t('editor.created') : t('editor.saved'), {
        description: target.inMemory ? t('editor.savedInMemory') : target.layer.title,
      });
      onDone();
    } catch (error) {
      toast.error(t('editor.saveError'), { description: describeError(error, t) });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (): Promise<void> => {
    if (editing.kind !== 'existing') return;
    setBusy('deleting');
    try {
      await target.remove(editing.key);
      toast.success(t('editor.deleted'));
      setConfirmDelete(false);
      onDone();
    } catch (error) {
      toast.error(t('editor.deleteError'), { description: describeError(error, t) });
    } finally {
      setBusy(null);
    }
  };

  const geometryType = session.geometry()?.type;
  const hint =
    sketch.drawing && editing.kind === 'new'
      ? t(`editor.drawHints.${editing.template.mode}`)
      : geometryType === 'Point'
        ? t('editor.editHints.point')
        : t('editor.editHints.shape');

  return (
    <section
      className="space-y-4 rounded-xl border border-primary/30 bg-primary/[0.03] p-3"
      aria-label={isNew ? t('editor.newFeature') : t('editor.editFeature')}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {isNew ? t('editor.newFeature') : t('editor.editing')}
          </p>
          <p className="truncate text-sm font-semibold">
            {editing.kind === 'new'
              ? (editing.template.label ?? t(`modes.${editing.template.mode}`))
              : `${target.layer.title} · #${editing.key}`}
          </p>
        </div>
        {toolbarVisible && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => session.undo()}
            disabled={!sketch.canUndo || busy !== null}
            aria-label={t('editor.undoLabel')}
          >
            <Undo2Icon /> {t('editor.undo')}
          </Button>
        )}
      </header>

      {toolbarVisible && <p className="text-xs text-muted-foreground">{hint}</p>}

      <FeatureForm
        formId={formId}
        fields={target.fields}
        attributes={editing.attributes}
        disabled={busy !== null || !canSave}
        onSubmit={(attributes) => void save(attributes)}
        footer={(reset, dirty) => (
          // Always rendered (disabled when unchanged) so the layout does not shift while typing.
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={!dirty || busy !== null}>
            <RotateCcwIcon /> {t('editor.resetAttributes')}
          </Button>
        )}
      />

      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        {canSave && (
          <Button
            type="submit"
            form={formId}
            size="sm"
            disabled={busy !== null || sketch.drawing || !sketch.hasSketch}
          >
            {busy === 'saving' ? <LoaderCircleIcon className="animate-spin" /> : <SaveIcon />}
            {isNew ? t('editor.create') : t('editor.save')}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onDone} disabled={busy !== null}>
          {t('editor.cancel')}
        </Button>
        {canDelete && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmDelete(true)}
            disabled={busy !== null}
          >
            <Trash2Icon /> {t('editor.delete')}
          </Button>
        )}
      </div>

      <Dialog open={confirmDelete} onOpenChange={(open) => busy === null && setConfirmDelete(open)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('editor.confirmDelete.title')}</DialogTitle>
            <DialogDescription>
              {target.inMemory
                ? t('editor.confirmDelete.inMemory')
                : t('editor.confirmDelete.server', { title: target.layer.title })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={busy !== null}>
                {t('editor.confirmDelete.keep')}
              </Button>
            </DialogClose>
            <Button variant="destructive" onClick={() => void remove()} disabled={busy !== null}>
              {busy === 'deleting' ? <LoaderCircleIcon className="animate-spin" /> : <Trash2Icon />}
              {t('editor.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
