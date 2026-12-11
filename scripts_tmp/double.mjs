const TOKEN = "exq-hlBp0lyY81DXMYrSlcdq_Mtj60g3NoRlI6xKgtA";
const ACTION = "40b8c0959ed66dc74369bc0f18267dbb86c4dcb258";
const PLAN = "232cb044-c2d6-44fd-87ce-20770c529e6f";
async function one(i) {
  const fd = new FormData();
  fd.append(`$ACTION_ID_${ACTION}`, "");
  fd.append("planId", PLAN);
  const res = await fetch("http://localhost:3000/pricing", {
    method: "POST",
    headers: { Cookie: `fw_session=${TOKEN}` },
    body: fd,
    redirect: "manual",
  });
  console.log(`req ${i}: status=${res.status} location=${res.headers.get("location")}`);
}
await Promise.all([one(1), one(2)]);
