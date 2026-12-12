import type { Translate } from '@/core/i18n';
import { errorMessage } from '@/lib/async';

/** Problems of the edit widget shown to users, translated as `errors.<code>`. */
export type EditErrorCode =
  | 'layerDataHttp'
  | 'featureGone'
  | 'noNewFeatureId'
  | 'unsupportedSource'
  | 'editRejected'
  | 'noGeometry'
  | 'geometryNotEditable'
  | 'geometryInvalid';

/**
 * An error with a translatable explanation. `message` stays in English (logs,
 * tests); {@link describeError} shows the translation.
 */
export class EditError extends Error {
  readonly code: EditErrorCode;
  readonly values: Readonly<Record<string, string | number>>;

  constructor(code: EditErrorCode, message: string, values: Readonly<Record<string, string | number>> = {}) {
    super(message);
    this.name = 'EditError';
    this.code = code;
    this.values = values;
  }
}

/** User-facing text of any error: translated for {@link EditError}, the error message otherwise. */
export function describeError(error: unknown, t: Translate): string {
  return error instanceof EditError ? t(`errors.${error.code}`, error.values) : errorMessage(error);
}
