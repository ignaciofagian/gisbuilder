import { describe, expect, it } from 'vitest';
import { groupIssues, type MigrationIssue } from './app-import';

const issue = (level: MigrationIssue['level'], subject: string): MigrationIssue => ({
  level,
  scope: 'widget',
  subject,
  message: `${subject} message`,
});

describe('groupIssues', () => {
  it('groups by level, most serious first, without empty groups', () => {
    const groups = groupIssues([issue('info', 'a'), issue('unsupported', 'b'), issue('info', 'c')]);
    expect(groups.map((group) => group.level)).toEqual(['unsupported', 'info']);
    expect(groups[1]!.issues.map((item) => item.subject)).toEqual(['a', 'c']);
  });
});
