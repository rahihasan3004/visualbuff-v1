import { spawn } from 'node:child_process';
const child = spawn('node', ['companion/index.js'], {
  cwd: 'D:/VisualBuff/Afterglow',
  env: { ...process.env, VISUALBUFF_WORKSPACE: 'D:/VisualBuff/Afterglow/companion-workspace' },
  stdio: ['pipe','pipe','pipe'],
});
let buf = '';
child.stdout.on('data', d => { buf += d.toString(); process.stdout.write(d); });
child.stderr.on('data', d => { process.stderr.write(d); });
const send = (obj) => child.stdin.write(JSON.stringify(obj)+'\n');
// initialize
send({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'test',version:'1'}}});
setTimeout(() => {
  send({jsonrpc:'2.0',method:'notifications/initialized'});
  // dangerous command
  send({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'run_command',arguments:{command:'rm -rf /',cwd:'.'}}});
}, 500);
setTimeout(() => {
  // safe command
  send({jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'run_command',arguments:{command:'mkdir test-folder',cwd:'.'}}});
}, 1500);
setTimeout(() => {
  child.kill();
  process.exit(0);
}, 8000);
