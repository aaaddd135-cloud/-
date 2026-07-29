const { spawn } = require('child_process');

const child = spawn(
  'cmd.exe',
  ['/d', '/s', '/c', 'npm.cmd exec vite -- --host 127.0.0.1 --port 5173 --strictPort'],
  {
    cwd: require('path').join(__dirname, '..'),
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  },
);
child.unref();
console.log(child.pid);
