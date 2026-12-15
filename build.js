const fs = require('fs');
const path = require('path');

const wwwDir = path.join(__dirname, 'www');
const publicDir = path.join(__dirname, 'public');

const targetDirs = [wwwDir, publicDir];
for (const dir of targetDirs) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// Đọc các file src theo thứ tự
const srcFiles = [
  'zh.js',
  'icons.jsx',
  'charts.jsx',
  'components.jsx',
  'overview.jsx',
  'transactions.jsx',
  'debts.jsx',
  'budget.jsx',
  'notes.jsx',
  'note-draft.jsx',
  'settings.jsx',
  'app.jsx',
];

let jsx = '';
for (const file of srcFiles) {
  const filePath = path.join(__dirname, 'src', file);
  if (!fs.existsSync(filePath)) {
    throw new Error('Missing build input: src/' + file);
  }
  const content = fs.readFileSync(filePath, 'utf8');
  jsx += (jsx ? '\n\n' : '') + content;
  console.log('  src/' + file);
}

// Đọc template
const template = fs.readFileSync(path.join(__dirname, 'index.template.html'), 'utf8');

// Replace placeholder
const placeholder = '<!-- {{JSX}} -->';
if (template.split(placeholder).length !== 2) throw new Error('Expected exactly one JSX placeholder in index.template.html');
const html = template.replace(placeholder, () => jsx);

// Ghi ra index.html
fs.writeFileSync(path.join(__dirname, 'index.html'), html, 'utf8');
console.log('Generated index.html');

// Copy ra www/ và public/
const filesToCopy = ['index.html', 'style.css', 'data.js'];
for (const dir of targetDirs) {
  for (const file of filesToCopy) {
    const srcPath = path.join(__dirname, file);
    const destPath = path.join(dir, file);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// The vanilla HTML app does not have a bundler to import Capacitor core.
// Ship the bridge explicitly so native plugins can be called from JSX.
const capacitorBridge = path.join(__dirname, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js');
if (fs.existsSync(capacitorBridge)) {
  fs.copyFileSync(capacitorBridge, path.join(__dirname, 'capacitor.js'));
  for (const dir of targetDirs) {
    fs.copyFileSync(capacitorBridge, path.join(dir, 'capacitor.js'));
  }
}
// Copy app icon for favicon/brand mark (ưu tiên icon trong suốt đã cắt nền, fallback icon gốc)
const transparentSrc = path.join(__dirname, 'assets', 'icon_transparent.png');
const iconSrc = path.join(__dirname, 'assets', 'icon.png');
const faviconSrc = fs.existsSync(transparentSrc) ? transparentSrc : iconSrc;
if (fs.existsSync(faviconSrc)) {
  for (const dir of targetDirs) {
    fs.copyFileSync(faviconSrc, path.join(dir, 'icon.png'));
  }
}
console.log('Copied to www/ and public/');
console.log('Build hoàn tất!');

