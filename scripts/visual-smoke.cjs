const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const projectRoot = path.join(__dirname, '..');
const qaRoot = path.join(projectRoot, 'pet-runs', 'glasses-crawler', 'qa');
const approvedLongQuote = '所有信科数模就我的奖最多最高，所有信科数模就我奖最废';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(window, expression, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await window.webContents.executeJavaScript(expression, true)) return;
    await delay(100);
  }
  throw new Error(`Timed out waiting for: ${expression}`);
}
async function clickAt(window, bounds, button) {
  const x = Math.round(bounds.x + bounds.width / 2);
  const y = Math.round(bounds.y + bounds.height / 2);
  window.webContents.sendInputEvent({ type: 'mouseMove', x, y });
  window.webContents.sendInputEvent({ type: 'mouseDown', button, x, y, clickCount: 1 });
  window.webContents.sendInputEvent({ type: 'mouseUp', button, x, y, clickCount: 1 });
  await delay(180);
}
async function dragBy(window, bounds, deltaX, deltaY) {
  const startX = Math.round(bounds.x + bounds.width / 2);
  const startY = Math.round(bounds.y + bounds.height / 2);
  window.webContents.sendInputEvent({ type: 'mouseMove', x: startX, y: startY });
  window.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', x: startX, y: startY, clickCount: 1 });
  for (let step = 1; step <= 5; step += 1) {
    window.webContents.sendInputEvent({
      type: 'mouseMove',
      button: 'left',
      x: Math.round(startX + deltaX * step / 5),
      y: Math.round(startY + deltaY * step / 5),
    });
    await delay(35);
  }
  window.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', x: startX + deltaX, y: startY + deltaY, clickCount: 1 });
  await delay(250);
}
async function saveScreenshot(window, name) {
  const image = await window.capturePage();
  fs.writeFileSync(path.join(qaRoot, name), image.toPNG());
}

async function run() {
  fs.mkdirSync(qaRoot, { recursive: true });
  const window = new BrowserWindow({
    width: 1180,
    height: 760,
    show: false,
    backgroundColor: '#263740',
    webPreferences: { contextIsolation: true, nodeIntegration: false, offscreen: true },
  });
  await window.loadFile(path.join(projectRoot, 'dist', 'index.html'));
  await window.webContents.executeJavaScript(
    "document.documentElement.style.background='#263740';document.body.style.background='linear-gradient(135deg,#263740,#4b5960)'",
    true,
  );
  await waitFor(window, "Boolean(document.querySelector('.pet img')?.complete && document.querySelector('.pet img')?.naturalWidth)");

  const initialPetBounds = await window.webContents.executeJavaScript(
    "(() => { const r=document.querySelector('.pet').getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()",
    true,
  );
  await dragBy(window, initialPetBounds, 180, 105);
  const petBounds = await window.webContents.executeJavaScript(
    "(() => { const r=document.querySelector('.pet').getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height,dragging:document.querySelector('.pet').classList.contains('is-dragging')}; })()",
    true,
  );
  if (petBounds.x < initialPetBounds.x + 150 || petBounds.y < initialPetBounds.y + 75 || petBounds.dragging) {
    throw new Error(`Left-button drag did not move and release the pet correctly: ${JSON.stringify({ initialPetBounds, petBounds })}`);
  }
  await saveScreenshot(window, 'app-dragged.png');

  await clickAt(window, petBounds, 'right');
  await waitFor(window, "document.querySelectorAll('.quote-menu button').length === 10");
  await saveScreenshot(window, 'app-quote-menu.png');

  const quoteBounds = await window.webContents.executeJavaScript(
    `(() => { const b=[...document.querySelectorAll('.quote-menu button')].find(x=>x.textContent===${JSON.stringify(approvedLongQuote)}); const r=b.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()`,
    true,
  );
  await clickAt(window, quoteBounds, 'left');
  await waitFor(window, `document.querySelector('.quote-bubble')?.textContent === ${JSON.stringify(approvedLongQuote)}`);
  await window.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))', true);
  await delay(350);
  const renderedState = await window.webContents.executeJavaScript(
    "({menuCount:document.querySelectorAll('.quote-menu').length,bubbleText:document.querySelector('.quote-bubble')?.textContent})",
    true,
  );
  if (renderedState.menuCount !== 0 || renderedState.bubbleText !== approvedLongQuote) {
    throw new Error(`Unexpected rendered quote state: ${JSON.stringify(renderedState)}`);
  }
  await saveScreenshot(window, 'app-quote-bubble.png');
  await delay(6700);
  const dismissed = await window.webContents.executeJavaScript("!document.querySelector('.quote-bubble')", true);
  if (!dismissed) throw new Error('Quote bubble did not dismiss after 6.5 seconds.');
  window.destroy();
  console.log('Visual smoke passed: pet image loaded, left-button drag worked, 10-item right-click menu worked, quote bubble rendered and auto-dismissed.');
}

app.whenReady()
  .then(run)
  .then(() => app.quit())
  .catch(error => {
    console.error(error);
    app.exit(1);
  });
