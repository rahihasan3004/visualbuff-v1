import crypto from 'node:crypto';
const secret = process.env.APP_SECRET;
const uid = 'fead7617-a493-4aa9-8a38-42e8f00b3faa';
const exp = Math.floor(Date.now()/1000)+7200;
const payload = `tts:${uid}:${exp}`;
const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
console.log(JSON.stringify({uid, exp, sig}));
