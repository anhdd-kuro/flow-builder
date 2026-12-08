// The segmented control must share one React instance and paint in Desktop Vite and plain esbuild consumers.
// Render both builds with their emitted CSS, check the Props overrides, and reorder a hovered button so its tooltip must follow the button.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { buildSync } = require('esbuild');
const { runElectronProbe } = require('../../helpers/electronProbe.js');
const { ROOT, repoPath, sourceSpecifier } = require('../../helpers/sources.js');

const HARNESS = `
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import SegmentedControl from '@flow-builder/ui/segmented-control';
import ${sourceSpecifier('src/features/style/tokens.css')};
import ${sourceSpecifier('src/app/styles.css')};
import ${sourceSpecifier('src/features/props/valueChoices.css')};

const options = [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two', tooltip: 'Second option' }];
function Harness() {
  const [value, setValue] = useState('one');
  const [segmentOptions, setSegmentOptions] = useState(options);
  return <>
    <div className="style-panel-host" style={{ lineHeight: 3 }}>
      <div>
        <SegmentedControl ariaLabel="Default" options={segmentOptions} value={value} onChange={setValue} />
        <SegmentedControl ariaLabel="Hug" widthMode="hug" options={options} value="one" onChange={() => {}} />
      </div>
    </div>
    <SegmentedControl ariaLabel="Prop values" className="value-choices" widthMode="hug" options={options} value="one" onChange={() => {}} />
    <SegmentedControl ariaLabel="Disabled" disabled options={options} value="one" onChange={() => {}} />
    <button id="reverse-segments" type="button" onClick={() => setSegmentOptions([...options].reverse())}>Reverse</button>
    <button id="toggle-segment" type="button" onClick={() => setSegmentOptions(segmentOptions.length === 1 ? options : options.slice(0, 1))}>Toggle</button>
  </>;
}
createRoot(document.getElementById('root')).render(<Harness />);
`;

async function measureControls() {
  const group = (name) => document.querySelector('[role=radiogroup][aria-label="' + name + '"]');
  const track = group('Default');
  const hug = group('Hug');
  const override = group('Prop values');
  const disabled = group('Disabled');
  const indicator = track.querySelector('.u-segmented-indicator');
  const defaultStyle = getComputedStyle(track);
  const reference = document.createElement('div');
  reference.style.backgroundColor = 'var(--bg-input)';
  override.append(reference);
  const overrideColor = getComputedStyle(reference).backgroundColor;
  reference.remove();
  track.style.setProperty('--color-bg-inset', 'rgb(221, 228, 236)');

  const buttons = track.querySelectorAll('button');
  const buttonStyle = getComputedStyle(buttons[0]);
  const tightLineHeight = Number(buttonStyle.getPropertyValue('--line-height-tight'));
  const fontSize = Number.parseFloat(buttonStyle.fontSize);
  buttons[0].focus();
  buttons[0].dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }));
  await new Promise((resolve) => requestAnimationFrame(resolve));
  buttons[1].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  let popup;
  for (let frames = 0; frames < 120; frames++) {
    popup = document.querySelector('.u-segmented-popup[role=tooltip]');
    if (popup?.style.visibility === 'visible') {
      break;
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  const arrow = popup?.querySelector('.u-segmented-popup-arrow');
  const arrowStyle = arrow ? getComputedStyle(arrow) : undefined;

  const measurements = {
    trackDisplay: defaultStyle.display,
    trackPosition: defaultStyle.position,
    indicatorPosition: getComputedStyle(indicator).position,
    defaultPadding: defaultStyle.paddingTop,
    expectedDefaultPadding: defaultStyle.getPropertyValue('--space-2').trim(),
    overridePadding: getComputedStyle(override).paddingTop,
    overrideColor: getComputedStyle(override).backgroundColor,
    expectedOverrideColor: overrideColor,
    themeColor: defaultStyle.backgroundColor,
    buttonHeight: buttonStyle.height,
    expectedButtonHeight: buttonStyle.getPropertyValue('--size-control-md').trim(),
    buttonZIndex: buttonStyle.zIndex,
    buttonLineHeight: Number.parseFloat(buttonStyle.lineHeight),
    expectedButtonLineHeight: Math.round(tightLineHeight * fontSize * 100) / 100,
    hugUsesLessSpace: hug.getBoundingClientRect().width < track.getBoundingClientRect().width,
    hugButtonFlex: getComputedStyle(hug.querySelector('button')).flex,
    tooltipText: popup?.textContent,
    tooltipPosition: popup ? getComputedStyle(popup).position : undefined,
    tooltipArrowPosition: arrowStyle?.position,
    tooltipArrowWidth: arrowStyle?.borderTopWidth,
    disabledOpacity: getComputedStyle(disabled).opacity,
    disabledButtons: Array.from(disabled.querySelectorAll('button'), (button) => button.disabled),
    keyboardSelected: buttons[1].getAttribute('aria-checked'),
    keyboardFocus: document.activeElement === buttons[1],
  };

  document.getElementById('reverse-segments').click();
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const movedButton = track.querySelector('button');
  const movedPopup = document.querySelector('.u-segmented-popup[role=tooltip]');
  const movedArrow = movedPopup?.querySelector('.u-segmented-popup-arrow');
  const center = (element) => {
    const { left, width } = element.getBoundingClientRect();
    return left + width / 2;
  };
  const reordered = {
    originalButtonIsFirst: movedButton === buttons[1],
    tooltipText: movedPopup?.textContent,
    arrowDistance: movedArrow && Math.abs(center(movedArrow) - center(movedButton)),
  };

  const toggle = document.getElementById('toggle-segment');
  toggle.click();
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const tooltipRemoved = document.querySelector('.u-segmented-popup[role=tooltip]') === null;
  toggle.click();
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const tooltipAfterRestore = document.querySelector('.u-segmented-popup[role=tooltip]')?.textContent;
  return { ...measurements, reordered, tooltipRemoved, tooltipAfterRestore };
}

function waitForControls() {
  return new Promise((resolve, reject) => {
    let frames = 0;
    const sample = () => {
      if (document.querySelector('[role=radiogroup][aria-label=Disabled]')) {
        resolve();
      } else if (++frames < 120) {
        requestAnimationFrame(sample);
      } else {
        reject(new Error('The bundled controls did not render in 120 frames.'));
      }
    };
    requestAnimationFrame(sample);
  });
}

const PROBE = `
const { app, BrowserWindow } = require('electron');
const path = require('node:path');

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  try {
    await window.loadFile(path.join(__dirname, 'index.html'));
    await window.webContents.executeJavaScript(${JSON.stringify(`(${waitForControls})()`)});
    const measurements = await window.webContents.executeJavaScript(${JSON.stringify(`(${measureControls})()`)});
    console.log(JSON.stringify(measurements));
  } finally {
    window.destroy();
  }
}).then(() => app.exit(0), (error) => {
  console.error(error);
  app.exit(1);
});
`;

async function buildDesktopSource({ fixture, directory }) {
  const { build } = await import('vite');
  const html = path.join(directory, 'index.html');
  const lazy = path.join(directory, 'lazy');
  fs.mkdirSync(lazy);
  fs.writeFileSync(
    html,
    '<!doctype html><html><head><meta charset="UTF-8" /></head><body><div id="root"></div><script type="module" src="./entry.tsx"></script></body></html>',
  );
  fs.writeFileSync(path.join(lazy, 'index.tsx'), "import './index.css';");
  fs.writeFileSync(path.join(lazy, 'index.css'), '.lazy { outline: 1px solid red; }');
  // An index-named lazy chunk must not take the atomic rules away from the HTML entry.
  fs.appendFileSync(fixture, "\ndocument.addEventListener('click', () => void import('./lazy/index.tsx'), { once: true });\n");
  const bundle = await build({
    root: directory,
    configFile: repoPath('vite.config.mjs'),
    logLevel: 'error',
    build: {
      write: false,
      rollupOptions: { input: { 'flow-builder-renderer': html } },
    },
  });
  assert.ok(!Array.isArray(bundle), 'one Vite bundle');
  const entrypoints = bundle.output.filter((entry) => entry.type === 'chunk' && entry.isEntry);
  assert.equal(entrypoints.length, 1, 'the compiled harness has a module entry');
  const modules = bundle.output.filter((entry) => entry.type === 'chunk').flatMap(({ moduleIds }) => moduleIds);
  assert.ok(modules.includes(repoPath('packages/ui/src/SegmentedControl.tsx').replaceAll('\\', '/')), 'Vite compiles the source for Fast Refresh');
  assert.ok(
    bundle.output.some(({ fileName }) => /(?:^|\/)index-[\w-]+\.css$/.test(fileName)),
    'the fixture emits a competing index-named CSS asset',
  );
  for (const entry of bundle.output) {
    const filename = path.join(directory, entry.fileName);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, entry.type === 'asset' ? entry.source : entry.code);
  }
  return modules;
}

function buildPackageDefault({ fixture, directory }) {
  const basename = 'package-control';
  const { metafile } = buildSync({
    absWorkingDir: ROOT,
    entryPoints: [fixture],
    entryNames: basename,
    outdir: directory,
    jsx: 'automatic',
    format: 'esm',
    platform: 'browser',
    bundle: true,
    metafile: true,
    write: true,
  });
  fs.writeFileSync(
    path.join(directory, 'index.html'),
    `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${basename}.css"><div id="root"></div><script type="module" src="${basename}.js"></script>`,
  );
  return Object.keys(metafile.inputs);
}

async function checkRenderedControl(compile) {
  const scratch = repoPath('node_modules/.stacki-test');
  fs.mkdirSync(scratch, { recursive: true });
  const directory = fs.mkdtempSync(path.join(scratch, 'segmented-control-package-'));
  try {
    const fixture = path.join(directory, 'entry.tsx');
    fs.writeFileSync(fixture, HARNESS);
    const modules = await compile({ fixture, directory });
    const reactEntries = new Set(modules.filter((identifier) => /(?:^|\/)node_modules\/react\/index\.js$/.test(identifier.replaceAll('\\', '/'))));
    assert.equal(reactEntries.size, 1, 'the control and Desktop resolve one React entry');
    const probe = path.join(directory, 'probe.cjs');
    fs.writeFileSync(probe, PROBE);
    const environment = { ...process.env };
    delete environment.ELECTRON_RUN_AS_NODE;
    const run = runElectronProbe(require('electron'), [probe], { env: environment });
    assert.equal(run.status, 0, run.error?.message || run.stderr);
    const styles = JSON.parse(run.stdout.trim());
    assert.equal(styles.trackDisplay, 'flex', 'generated CSS lays out the control');
    assert.equal(styles.trackPosition, 'relative', 'generated CSS establishes the indicator container');
    assert.equal(styles.indicatorPosition, 'absolute', 'generated CSS positions the indicator');
    assert.equal(styles.defaultPadding, styles.expectedDefaultPadding, 'the track reads the shared spacing token');
    assert.equal(styles.overridePadding, '2px', 'the Props feature still overrides the track spacing');
    assert.equal(styles.overrideColor, styles.expectedOverrideColor, 'the Props feature still overrides the track background');
    assert.equal(styles.themeColor, 'rgb(221, 228, 236)', 'the atomic rule reads the current theme token');
    assert.equal(styles.buttonHeight, styles.expectedButtonHeight, 'the button reads the shared control height');
    assert.equal(styles.buttonZIndex, '1', 'the button stays above the indicator');
    assert.equal(styles.buttonLineHeight, styles.expectedButtonLineHeight, 'the inherited font reset preserves tight segment line spacing');
    assert.equal(styles.hugUsesLessSpace, true, 'hug mode shrinks the track around the labels');
    assert.equal(styles.hugButtonFlex, '0 0 auto', 'hug mode sizes each label by its content');
    assert.equal(styles.tooltipText, 'Second option', 'hover shows the active button tooltip');
    assert.equal(styles.tooltipPosition, 'fixed');
    assert.equal(styles.tooltipArrowPosition, 'absolute');
    assert.equal(styles.tooltipArrowWidth, '6px');
    assert.equal(styles.reordered.originalButtonIsFirst, true, 'the harness moves the original hovered button');
    assert.equal(styles.reordered.tooltipText, 'Second option', 'the tooltip keeps its option when the buttons are reordered');
    assert.ok(Number.isFinite(styles.reordered.arrowDistance) && styles.reordered.arrowDistance < 1, 'the tooltip arrow follows the reordered button');
    assert.equal(styles.tooltipRemoved, true, 'removing the hovered button dismisses its tooltip');
    assert.equal(styles.tooltipAfterRestore, undefined, 're-adding the option does not restore its old hover');
    assert.equal(styles.disabledOpacity, '0.5', 'generated CSS dims the disabled group');
    assert.deepEqual(styles.disabledButtons, [true, true]);
    assert.equal(styles.keyboardSelected, 'true', 'the right arrow still selects the next button');
    assert.equal(styles.keyboardFocus, true, 'the right arrow moves focus with the selection');
  } finally {
    fs.rmSync(directory, { force: true, recursive: true });
  }
}

test('Desktop compiles the segmented control source and renders its CSS with a single React', () => checkRenderedControl(buildDesktopSource));
test('the default segmented control export renders with plain esbuild and a single React', () => checkRenderedControl(buildPackageDefault));
