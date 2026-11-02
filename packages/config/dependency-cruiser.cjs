// Architecture as code. Each rule's comment is shown to the agent on violation, so it explains the fix.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular import. Fix: move the shared type or function into a lower layer (packages/core) and import it from both sides.",
      from: {},
      to: { circular: true },
    },
    {
      name: "ui-not-db",
      severity: "error",
      comment: "UI code imports the database layer. Fix: call a server action or service in packages/core instead.",
      from: { path: "^apps/[^/]+/(app|components)/" },
      to: { path: "(^packages/db/|drizzle|prisma|\\bpg\\b)" },
    },
    {
      name: "packages-not-apps",
      severity: "error",
      comment: "A shared package imports an app. Fix: invert the dependency; apps depend on packages, never the reverse.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "no-orphans",
      severity: "warn",
      comment: "File is imported by nothing. Fix: delete it or wire it in.",
      from: { orphan: true, pathNot: ["\\.d\\.ts$", "(^|/)\\.[^/]+\\.(js|cjs|mjs|ts)$", "\\.config\\.(js|cjs|mjs|ts)$"] },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default"] },
  },
};
