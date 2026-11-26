import { randomInt } from "node:crypto";
import * as E from "./engine.ts";

export interface Member { id: string; name: string; ready: boolean; connected: boolean }
export interface Room { code: string; hostId: string; isPublic: boolean; max: number; status: "lobby" | "playing"; members: Member[]; game?: E.State }
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class Rooms {
  rooms = new Map<string, Room>();
  byUser = new Map<string, string>();

  private newCode() { let c = ""; do { c = Array.from({ length: 5 }, () => ALPHA[randomInt(ALPHA.length)]).join(""); } while (this.rooms.has(c)); return c; }

  create(u: { id: string; name: string }, o: { isPublic: boolean; max: number }): Room {
    if (this.byUser.has(u.id)) throw new Error("already in a room");
    if (o.max < 6 || o.max > 20) throw new Error("max must be 6-20");
    const r: Room = { code: this.newCode(), hostId: u.id, isPublic: o.isPublic, max: o.max, status: "lobby", members: [{ ...u, ready: false, connected: true }] };
    this.rooms.set(r.code, r); this.byUser.set(u.id, r.code); return r;
  }

  join(code: string, u: { id: string; name: string }): Room {
    const r = this.rooms.get(code.toUpperCase()); if (!r) throw new Error("room not found");
    const m = r.members.find(x => x.id === u.id);
    if (m) { m.connected = true; return r; } // reconnect
    if (r.status !== "lobby") throw new Error("match already started");
    if (r.members.length >= r.max) throw new Error("room full");
    if (this.byUser.has(u.id)) throw new Error("already in another room");
    r.members.push({ ...u, ready: false, connected: true }); this.byUser.set(u.id, r.code); return r;
  }

  private room(uid: string) { const r = this.rooms.get(this.byUser.get(uid) ?? ""); if (!r) throw new Error("not in a room"); return r; }

  setReady(uid: string, ready: boolean) { const r = this.room(uid); if (r.status !== "lobby") throw new Error("not in lobby"); r.members.find(m => m.id === uid)!.ready = ready; return r; }

  disconnect(uid: string) { const r = this.rooms.get(this.byUser.get(uid) ?? ""); if (!r) return; const m = r.members.find(x => x.id === uid); if (m) m.connected = false; if (r.status === "lobby") this.leave(uid); return r; }

  leave(uid: string): Room | undefined {
    const r = this.room(uid);
    if (r.status === "playing") { r.members.find(m => m.id === uid)!.connected = false; return r; }
    r.members = r.members.filter(m => m.id !== uid); this.byUser.delete(uid);
    if (r.members.length === 0) { this.rooms.delete(r.code); return undefined; }
    if (r.hostId === uid) r.hostId = r.members[0].id;
    return r;
  }

  start(uid: string): Room {
    const r = this.room(uid);
    if (r.hostId !== uid) throw new Error("only host can start");
    if (r.members.length < 6) throw new Error("need at least 6 players");
    if (!r.members.every(m => m.ready || m.id === r.hostId)) throw new Error("not everyone is ready");
    r.game = E.createGame(r.members.map(m => ({ id: m.id, name: m.name })));
    r.status = "playing"; return r;
  }

  publicList() { return [...this.rooms.values()].filter(r => r.isPublic && r.status === "lobby").map(r => ({ code: r.code, players: r.members.length, max: r.max })); }
  lobbyView(r: Room) { return { code: r.code, hostId: r.hostId, max: r.max, status: r.status, isPublic: r.isPublic, members: r.members }; }
}
