/**
 * Spec scopes: which project a file belongs to.
 *
 * Ids are unique inside a project, not inside a file: a `SPEC.md` at the
 * project root and a `features/export.feature` describe the same project, so
 * `@AC-1` in both is one requirement. But two different projects — two
 * example directories in this repo, say — each have their own `AC-1`.
 *
 * The scope is therefore the spec file's directory, with a trailing
 * `features/` (or `spec/`) stripped so a feature file and a root spec land in
 * the same scope.
 */

/**
 * The scope a spec file belongs to. `.` means the repository root.
 *
 * @param {string} file path of the spec file, relative to the repository root
 * @returns {string}
 */
export function specScope(file) {
  const dir = String(file || '').split('/').slice(0, -1).join('/');
  const parts = dir.split('/').filter(Boolean);
  if (parts.length && (parts[parts.length - 1] === 'features' || parts[parts.length - 1] === 'spec')) {
    parts.pop();
  }
  return parts.join('/') || '.';
}

/**
 * Is a file inside a scope?
 *
 * The root scope contains everything, so this is only interesting for a
 * nested project: `apps/web` contains `apps/web/src/list.js` and not
 * `apps/api/routes.js`.
 *
 * @param {string} scope a scope from {@link specScope}
 * @param {string} filePath path of the file, relative to the repository root
 * @returns {boolean}
 */
export function scopeContains(scope, filePath) {
  if (!scope || scope === '.') return true;
  const p = String(filePath || '').replace(/^\.\//, '');
  return p === scope || p.startsWith(`${scope}/`);
}
