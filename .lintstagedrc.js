const IGNORED_DIRS = [
  ".agent/",
  ".agents/",
  ".kilo/",
  ".kilocode/",
  ".claude/",
  ".gemini/",
  "agents/",
  "docs/skills/",
];

const filterIgnored = files =>
  files.filter(
    f => !IGNORED_DIRS.some(dir => f.replace(/\\/g, "/").includes(dir)),
  );

const quote = file => `"${file.replace(/"/g, '\\"')}"`;

module.exports = {
  "*.{ts,tsx}": files => {
    const filtered = filterIgnored(files);
    if (!filtered.length) return [];
    const list = filtered.map(quote).join(" ");
    return [
      `bun fmt --no-script ${list}`,
      `bun lint --no-script --fix ${list}`,
    ];
  },
  "*.{js,jsx}": files => {
    const filtered = filterIgnored(files);
    if (!filtered.length) return [];
    const list = filtered.map(quote).join(" ");
    return [
      `bun fmt --no-script ${list}`,
      `bun lint --no-script --fix ${list}`,
    ];
  },
  "*.{json,md}": files => {
    const filtered = filterIgnored(files);
    if (!filtered.length) return [];
    return [`bun fmt --no-script ${filtered.map(quote).join(" ")}`];
  },
  // Run typecheck for all files if any TS file changes
  // Using a function to ignore the passed filenames because typecheck needs the whole project
  "**/*.ts?(x)": () => "bun run typecheck",
};
