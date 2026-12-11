const uid = 'fead7617-a493-4aa9-8a38-42e8f00b3faa';
const exp = 1796976764;
const sig = 'IojLCC8OnDOZISKhWFxxcu6BxvYL2TlaMZkFjnlsVmU';
async function one(i) {
  const res = await fetch(`http://localhost:3000/api/voice/tts?u=${uid}&exp=${exp}&sig=${sig}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'hello', voice_id: 'abc12345' }),
  });
  const txt = await res.text();
  console.log(`req ${i}: status=${res.status} body=${txt.slice(0,120)}`);
}
await Promise.all([one(1),one(2),one(3),one(4),one(5)]);
