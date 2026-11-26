import test from "node:test";
import assert from "node:assert/strict";
import { Rooms } from "./rooms.ts";
const u = (i: number) => ({ id: "u" + i, name: "U" + i });
function full(n = 6) { const R = new Rooms(); const r = R.create(u(0), { isPublic: true, max: 8 }); for (let i = 1; i < n; i++) { R.join(r.code, u(i)); R.setReady("u" + i, true); } return { R, r }; }

test("create/join/limits", () => {
  const R = new Rooms(); const r = R.create(u(0), { isPublic: false, max: 6 });
  assert.throws(() => R.create(u(9), { isPublic: false, max: 5 }));
  for (let i = 1; i < 6; i++) R.join(r.code.toLowerCase(), u(i));
  assert.throws(() => R.join(r.code, u(7)), /full/);
});
test("start requires host, 6 players, ready", () => {
  const { R, r } = full(6); assert.throws(() => R.start("u1"), /host/);
  R.setReady("u3", false); assert.throws(() => R.start("u0"), /ready/); R.setReady("u3", true);
  R.start("u0"); assert.equal(r.status, "playing"); assert.equal(r.game!.players.length, 6);
  assert.throws(() => R.join(r.code, u(8)), /started/);
});
test("host leaves -> migrates; empty room deleted", () => {
  const { R, r } = full(6); R.leave("u0"); assert.equal(r.hostId, "u1");
  for (let i = 1; i < 6; i++) R.leave("u" + i); assert.equal(R.rooms.size, 0);
});
test("reconnect during match keeps seat", () => {
  const { R, r } = full(6); R.start("u0"); R.disconnect("u2");
  assert.equal(r.members.find(m => m.id === "u2")!.connected, false);
  R.join(r.code, u(2)); assert.equal(r.members.find(m => m.id === "u2")!.connected, true);
});
test("public list only shows open lobbies", () => {
  const { R } = full(6); assert.equal(R.publicList().length, 1); R.start("u0"); assert.equal(R.publicList().length, 0);
});
