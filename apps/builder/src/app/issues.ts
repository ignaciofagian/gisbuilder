import { createContext, useContext } from 'react';
import type { Issue } from '~/state/validation';

export const IssuesContext = createContext<readonly Issue[]>([]);

/** Validation problems of the whole document. */
export function useIssues(): readonly Issue[] {
  return useContext(IssuesContext);
}

/** The first problem exactly at `path`, for inline field errors. */
export function useIssueAt(path: readonly (string | number)[]): string | undefined {
  return useIssues().find(
    (issue) => issue.path.length === path.length && path.every((key, index) => issue.path[index] === key),
  )?.message;
}
