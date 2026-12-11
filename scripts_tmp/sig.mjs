import crypto from 'node:crypto';
const secret = "ws_f7c479d02352144be7531939ac003d5d6e68259673454316e10d97ee304e06cf";
const body = JSON.stringify({type:"membership.activated",data:{id:"mem_test",status:"active",user:{email:"qa-1796969156810@example.com"},plan:{id:"plan_unknown"},current_period_end:"2026-12-31T00:00:00Z"}});
const id = "msg_test_1";
const ts = Math.floor(Date.now()/1000).toString();
const want = crypto.createHmac('sha256', secret).update(`${id}.${ts}.${body}`).digest('base64');
console.log(JSON.stringify({id, ts, body, sig: `v1,${want}`}));
