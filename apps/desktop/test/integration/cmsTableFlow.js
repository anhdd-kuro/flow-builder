// Goal: see the CMS table work like Airtable in the real app, end to end, and keep screenshots for a person: cells
// edit where they are (text, numbers, switches, long text in a box over the cell with no backdrop, dates, pictures and
// rich text in panels anchored to the cell), the keyboard moves, edits, clears and undoes; the view bar hides, moves,
// pins, sorts, filters and groups fields and sets the row height; a field's header drags to move its column; saved
// views are written to `.stacki/cms-views.json`, survive a relaunch, and degrade when they name a field that is gone;
// a 5,000-row collection opens, sorts and scrolls within a budget; and the table fits a phone's width.
//
// Method: a generated fixture project in a temporary directory (the studio fixture site, its installed packages cloned
// beside it copy-on-write), never the owner's projects. The built app (`npm run build:runtime`, `npx vite build`) is
// launched by Playwright's Electron driver with a mock keychain, its own user data directory, a hidden window and
// stand-in `claude` and `codex` commands first on PATH, and driven with real clicks, drags and keys. Files are read
// from disk to check what was written. Outside the gate (it starts the dev server):
// `node test/integration/cmsTableFlow.js <screenshot directory>`.
module.exports = require('./cmsTableFixture.js');

if (require.main === module) {
  require('./cmsTableSteps.js')
    .run()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
