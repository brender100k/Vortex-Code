const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

/**
 * electron-builder afterPack hook:
 * Embeds electron/icon.ico and Windows metadata directly into Vortex Code.exe
 * using rcedit WITHOUT triggering electron-builder's winCodeSign symlink error on GitHub Actions.
 */
exports.default = async function embedIcon(context) {
  if (context.electronPlatformName !== 'win32') return;

  const appOutDir = context.appOutDir;
  const productFilename = context.packager.appInfo.productFilename;
  const exePath = path.join(appOutDir, `${productFilename}.exe`);
  const icoPath = path.join(__dirname, 'icon.ico');

  if (!fs.existsSync(exePath)) {
    console.warn('[embed-icon] EXE not found:', exePath);
    return;
  }
  if (!fs.existsSync(icoPath)) {
    console.warn('[embed-icon] ICO not found:', icoPath);
    return;
  }

  // Prefer calling rcedit-x64.exe directly (works across rcedit v3/v4/v5)
  const rceditBinCandidates = [
    path.join(__dirname, '..', 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe'),
    path.join(__dirname, '..', 'node_modules', 'rcedit', 'bin', 'rcedit.exe'),
  ];
  const rceditBin = rceditBinCandidates.find((p) => fs.existsSync(p));

  const version = context.packager.appInfo.version || '1.0.0';
  const args = [
    exePath,
    '--set-icon',
    icoPath,
    '--set-version-string',
    'ProductName',
    'Vortex Code',
    '--set-version-string',
    'FileDescription',
    'Vortex Code - Assistente Desktop Windows',
    '--set-version-string',
    'InternalName',
    'Vortex Code',
    '--set-version-string',
    'OriginalFilename',
    'Vortex Code.exe',
    '--set-version-string',
    'CompanyName',
    'Vortex Code',
    '--set-file-version',
    version,
    '--set-product-version',
    version,
  ];

  if (rceditBin) {
    console.log('[embed-icon] Embedding icon into', exePath, 'via', rceditBin);
    execFileSync(rceditBin, args, { stdio: 'inherit' });
    console.log('[embed-icon] Icon embedded successfully!');
    return;
  }

  // Fallback to JS API if bin path differs
  const rceditMod = require('rcedit');
  const rceditFn = typeof rceditMod === 'function' ? rceditMod : rceditMod.rcedit;
  if (typeof rceditFn === 'function') {
    await rceditFn(exePath, {
      icon: icoPath,
      'file-version': version,
      'product-version': version,
      'version-string': {
        ProductName: 'Vortex Code',
        FileDescription: 'Vortex Code - Assistente Desktop Windows',
        InternalName: 'Vortex Code',
        OriginalFilename: 'Vortex Code.exe',
        CompanyName: 'Vortex Code',
      },
    });
    console.log('[embed-icon] Icon embedded via rcedit module!');
    return;
  }

  throw new Error('[embed-icon] rcedit executable/module not found.');
};
