import test from "node:test";
import assert from "node:assert/strict";
import * as E from "./engine.ts";

const users = (n: number) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "P" + i }));
const first = (s: E.State, r: E.Role) => s.players.find(p => p.role === r)!;
const seeded = () => E.createGame(users(8), {}, () => 0);

test("role counts valid for 6..20", () => { for (let n = 6; n <= 20; n++) assert.equal(E.rolesFor(n).length, n); assert.throws(() => E.rolesFor(5)); });
test("wolf kills unprotected villager", () => {
  const s = seeded(); const w = first(s, "werewolf"), v = first(s, "villager");
  E.submitNight(s, w.id, { wolfTarget: v.id }); assert.deepEqual(E.resolveNight(s), [v.id]);
});
test("guard blocks, doctor heals, witch saves", () => {
  for (const role of ["guard", "doctor", "witch"] as const) {
    const s = seeded(); const v = first(s, "villager"), a = first(s, role);
    E.submitNight(s, first(s, "werewolf").id, { wolfTarget: v.id });
    E.submitNight(s, a.id, role === "guard" ? { guardTarget: v.id } : role === "doctor" ? { doctorTarget: v.id } : { witchSave: true });
    assert.deepEqual(E.resolveNight(s), [], role);
  }
});
test("poison kills and is single-use; guard cannot repeat target", () => {
  const s = seeded(); const wi = first(s, "witch"), v = first(s, "villager");
  E.submitNight(s, wi.id, { witchPoison: v.id }); assert.deepEqual(E.resolveNight(s), [v.id]);
  assert.throws(() => E.submitNight(s, wi.id, { witchPoison: first(s, "guard").id }));
  const g = first(s, "guard"); s.phase = "night"; E.submitNight(s, g.id, { guardTarget: wi.id }); E.resolveNight(s);
  s.phase = "night"; assert.throws(() => E.submitNight(s, g.id, { guardTarget: wi.id }));
});
test("role abuse and double vote rejected", () => {
  const s = seeded(); assert.throws(() => E.submitNight(s, first(s, "villager").id, { wolfTarget: first(s, "guard").id }));
  s.phase = "vote"; E.castVote(s, "p0", "p1"); assert.throws(() => E.castVote(s, "p0", "p2"));
});
test("tie eliminates nobody; majority eliminates", () => {
  const s = seeded(); s.phase = "vote"; E.castVote(s, "p0", "p1"); E.castVote(s, "p1", "p0");
  assert.equal(E.resolveVote(s).tie, true); s.phase = "vote";
  E.castVote(s, "p0", "p1"); E.castVote(s, "p2", "p1"); E.castVote(s, "p1", "p0");
  assert.equal(E.resolveVote(s).eliminated, "p1");
});
test("win conditions", () => {
  const s = seeded(); s.players.forEach(p => { if (E.teamOf(p.role) === "wolves") p.alive = false; });
  assert.equal(E.checkWin(s), "village");
  const t = seeded(); t.players.forEach(p => { if (E.teamOf(p.role) === "village") p.alive = false; });
  assert.equal(E.checkWin(t), "wolves");
});
test("secret roles are not leaked", () => {
  const s = seeded(); const v = first(s, "villager"); const view = E.viewFor(s, v.id);
  assert.equal(view.players.filter(p => p.role).length, 1);
  const w = E.viewFor(s, first(s, "werewolf").id);
  assert.ok(w.players.filter(p => p.role).every(p => E.teamOf(p.role!) === "wolves"));
});
