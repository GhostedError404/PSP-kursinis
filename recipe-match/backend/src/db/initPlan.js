export const BASE_FILES = ['schema.sql', 'public-recipes.sql'];
export const DEMO_FILES = ['seed-demo.sql'];

export function initPlan({ demoMode, alreadyInitialised, ifEmpty, migrations }) {
  const runBase = !(ifEmpty && alreadyInitialised);
  const base = runBase ? [...BASE_FILES, ...(demoMode ? DEMO_FILES : [])] : [];
  const sortedMigrations = [...migrations].filter((f) => f.endsWith('.sql')).sort();
  return {
    files: [...base, ...sortedMigrations.map((f) => `migrations/${f}`)],
    skippedBase: !runBase,
  };
}
