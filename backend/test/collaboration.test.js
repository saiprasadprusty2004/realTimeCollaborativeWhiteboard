const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const mongoose = require("mongoose");
const { io } = require("socket.io-client");
const createServer = require("../server");
const { validBoard, normalize } = require("../board");

const line = id => ({ id, type:"LINE", x1:1, x2:30, y1:10, y2:9, size:3, stroke:"#ad83ae" });

test("older boards with duplicate array indexes and slider values stay editable", () => {
  const items = normalize([line(0), { ...line(0), size:"8" }]);
  assert.equal(items[1].size,8);
  assert.equal(validBoard(items),true);
  assert.deepEqual(normalize(items),items);
});

test("rejects broken shapes and duplicate object IDs", () => {
  assert.equal(validBoard([line("x")]),true);
  assert.equal(validBoard([line("x"),line("x")]),false);
  assert.equal(validBoard([{ ...line("x"), type:"BRUSH" }]),false);
  assert.equal(validBoard([{ ...line("x"), x1:Infinity }]),false);
});

test("local database, REST and two Socket.IO editors", {
  skip: !process.env.TEST_MONGO_PORT && "Set TEST_MONGO_PORT to run integration tests",
  timeout:30000
}, async t => {
  const port = Number(process.env.TEST_MONGO_PORT);
  assert.ok(Number.isInteger(port));
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect("mongodb://127.0.0.1:" + port + "/test_" + randomUUID().replaceAll("-",""),
    { serverSelectionTimeoutMS:4000 });
  const { server, io:hub } = createServer();
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const url = "http://127.0.0.1:"+server.address().port;
  const clients = [];
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await hub.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  const request = async (path, user, method, body, status=200) => {
    const res = await fetch(url + "/api/" + path, { method, headers:{
      Authorization:"Bearer " + user?.token, "Content-Type":"application/json"
    },body:JSON.stringify(body) });
    const data = await res.json();
    assert.equal(res.status,status,path+" "+JSON.stringify(data.error));
    return data;
  };
  const register = email => request("users/register",null,"POST",{email,password:"test-password"},201);
  const owner = await register("owner@example.com");
  const guest = await register("guest@example.com");
  const login = await request("users/login",null,"POST",{email:owner.email,password:"test-password"});
  assert.equal(login.id,owner.id);
  const { starter } = await import("../../whiteboard-tutorial/src/starter.js");
  const { canvasId:id } = await request("canvas/create",owner,"POST",starter,201);
  const load = "canvas/load/"+id;
  await request(load,guest,"GET",undefined,403);
  await request(load,null,"GET",undefined,401);
  function client(user) {
    const socket = io(url,{auth:{id,token:user?.token},forceNew:true,reconnection:false,transports:["websocket"]});
    clients.push(socket);
    return socket;
  }
  for (const user of [null,guest]) {
    const [err] = await once(client(user),"connect_error");
    assert.equal(err.message,"Access denied.");
  }
  await request("canvas/share/"+id,owner,"PUT",{email:guest.email});
  await request("canvas/delete/"+id,guest,"DELETE",undefined,403);
  const a = client(owner), b = client(guest);
  const loads = await Promise.all([once(a,"load"),once(b,"load")]);
  assert.equal(loads[1][0].elements.length,starter.elements.length);
  const edit = (socket, put, remove=[]) => socket.timeout(5000).emitWithAck("edit",{put,remove});
  const patches = Promise.all([once(a,"patch"),once(b,"patch")]);
  const edits = await Promise.all([edit(a,[line("first")]),edit(b,[line("second")])]);
  assert.deepEqual(edits.map(x=>x.revision).sort(),[1,2]);
  await patches;
  const saved = await request(load,owner,"GET");
  assert.equal(saved.elements.length,starter.elements.length+2);
  assert.ok((await edit(a,[{id:"bad"}])).error);
  await edit(b,[],["second"]);
  const left = once(b,"disconnect");
  await request("canvas/unshare/"+id,owner,"PUT",{userIdToRemove:guest.id});
  await left;
  await request(load,guest,"GET",undefined,403);
  const [snapshot] = await once(client(owner),"load");
  assert.ok(snapshot.elements.some(e=>e.id==="first"));
  assert.ok(!snapshot.elements.some(e=>e.id==="second"));
  await request("canvas/delete/"+id,owner,"DELETE");
});
