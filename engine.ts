// Server-authoritative game engine. Pure functions, no I/O, fully testable.
import { randomInt } from "node:crypto";

export type Role = "werewolf" | "ghost" | "witch" | "guard" | "doctor" | "villager";
export type Team = "village" | "wolves";
export type Phase = "night" | "day" | "vote" | "ended";

export interface Player { id: string; name: string; role: Role; alive: boolean }
export interface Config { tieRule: "none" | "revote"; doctorHeals: number; guardSelfProtect: boolean; revealRolesOnDeath: boolean }
export interface NightActions { wolfTarget?: string; guardTarget?: string; doctorTarget?: string; witchSave?: boolean; witchPoison?: string }
export interface State {
  players: Player[]; phase: Phase; round: number; config: Config;
  night: NightActions; lastGuardTarget?: string; doctorHealsLeft: number;
  witchSaveUsed: boolean; witchPoisonUsed: boolean; votes: Record<string, string>; winner?: Team;
}

export const defaultConfig: Config = { tieRule: "none", doctorHeals: 2, guardSelfProtect: true, revealRolesOnDeath: false };
export const teamOf = (r: Role): Team => (r === "werewolf" || r === "ghost" ? "wolves" : "village");

export function rolesFor(n: number): Role[] {
  if (n < 6 || n > 20) throw new Error("players must be 6-20");
  const wolves = Math.max(1, Math.floor(n / 4));
  const roles: Role[] = ["witch", "guard", "doctor"];
  if (n >= 8) roles.push("ghost");
  for (let i = 0; i < wolves; i++) roles.push("werewolf");
  while (roles.length < n) roles.push("villager");
  return roles;
}

export function shuffle<T>(a: T[], rnd: (n: number) => number = randomInt): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export function createGame(users: { id: string; name: string }[], config: Partial<Config> = {}, rnd?: (n: number) => number): State {
  const roles = shuffle(rolesFor(users.length), rnd);
  const cfg = { ...defaultConfig, ...config };
  return {
    players: users.map((u, i) => ({ ...u, role: roles[i], alive: true })),
    phase: "night", round: 1, config: cfg, night: {}, doctorHealsLeft: cfg.doctorHeals,
    witchSaveUsed: false, witchPoisonUsed: false, votes: {},
  };
}

const get = (s: State, id: string) => { const p = s.players.find(x => x.id === id); if (!p) throw new Error("unknown player"); return p; };
const living = (s: State, id: string) => { const p = get(s, id); if (!p.alive) throw new Error("player is dead"); return p; };

export function submitNight(s: State, actorId: string, a: NightActions): void {
  if (s.phase !== "night") throw new Error("not night");
  const actor = living(s, actorId);
  if (a.wolfTarget !== undefined) {
    if (teamOf(actor.role) !== "wolves") throw new Error("not a wolf");
    if (teamOf(living(s, a.wolfTarget).role) === "wolves") throw new Error("cannot target wolf");
    s.night.wolfTarget = a.wolfTarget;
  }
  if (a.guardTarget !== undefined) {
    if (actor.role !== "guard") throw new Error("not guard");
    living(s, a.guardTarget);
    if (a.guardTarget === s.lastGuardTarget) throw new Error("same target twice in a row");
    if (a.guardTarget === actorId && !s.config.guardSelfProtect) throw new Error("self protect disabled");
    s.night.guardTarget = a.guardTarget;
  }
  if (a.doctorTarget !== undefined) {
    if (actor.role !== "doctor") throw new Error("not doctor");
    if (s.doctorHealsLeft <= 0) throw new Error("no heals left");
    living(s, a.doctorTarget);
    s.night.doctorTarget = a.doctorTarget;
  }
  if (a.witchSave !== undefined || a.witchPoison !== undefined) {
    if (actor.role !== "witch") throw new Error("not witch");
    if (a.witchSave) { if (s.witchSaveUsed) throw new Error("save used"); s.night.witchSave = true; }
    if (a.witchPoison) { if (s.witchPoisonUsed) throw new Error("poison used"); living(s, a.witchPoison); s.night.witchPoison = a.witchPoison; }
  }
}

export function checkWin(s: State): Team | undefined {
  const w = s.players.filter(p => p.alive && teamOf(p.role) === "wolves").length;
  const v = s.players.filter(p => p.alive && teamOf(p.role) === "village").length;
  if (w === 0) return "village";
  if (w >= v) return "wolves";
  return undefined;
}

export function resolveNight(s: State): string[] {
  if (s.phase !== "night") throw new Error("not night");
  const n = s.night, dead = new Set<string>();
  const v = n.wolfTarget;
  if (v) {
    const saved = n.guardTarget === v || n.doctorTarget === v || n.witchSave === true;
    if (!saved) dead.add(v);
  }
  if (n.doctorTarget) s.doctorHealsLeft--;
  if (n.witchSave) s.witchSaveUsed = true;
  if (n.witchPoison) { s.witchPoisonUsed = true; dead.add(n.witchPoison); }
  s.lastGuardTarget = n.guardTarget;
  dead.forEach(id => { get(s, id).alive = false; });
  s.night = {};
  s.winner = checkWin(s);
  s.phase = s.winner ? "ended" : "day";
  return [...dead];
}

export function startVote(s: State): void { if (s.phase !== "day") throw new Error("not day"); s.phase = "vote"; s.votes = {}; }

export function castVote(s: State, voterId: string, targetId: string): void {
  if (s.phase !== "vote") throw new Error("not voting");
  living(s, voterId); living(s, targetId);
  if (s.votes[voterId]) throw new Error("already voted");
  s.votes[voterId] = targetId;
}

export function resolveVote(s: State): { eliminated?: string; tie: boolean } {
  if (s.phase !== "vote") throw new Error("not voting");
  const c: Record<string, number> = {};
  Object.values(s.votes).forEach(t => (c[t] = (c[t] ?? 0) + 1));
  const max = Math.max(0, ...Object.values(c));
  const top = Object.keys(c).filter(k => c[k] === max);
  if (top.length !== 1) {
    s.votes = {};
    if (s.config.tieRule === "none") { s.phase = "night"; s.round++; }
    return { tie: true };
  }
  get(s, top[0]).alive = false;
  s.winner = checkWin(s);
  s.phase = s.winner ? "ended" : "night";
  if (!s.winner) s.round++;
  s.votes = {};
  return { eliminated: top[0], tie: false };
}

// What a given player is allowed to see. Never send raw State to clients.
export function viewFor(s: State, id: string) {
  const me = get(s, id);
  const seeAll = s.phase === "ended";
  return {
    phase: s.phase, round: s.round, winner: s.winner, me: { id, role: me.role, alive: me.alive },
    players: s.players.map(p => ({
      id: p.id, name: p.name, alive: p.alive,
      role: seeAll || p.id === id || (teamOf(me.role) === "wolves" && teamOf(p.role) === "wolves") || (!p.alive && s.config.revealRolesOnDeath) ? p.role : undefined,
    })),
    abilities: { doctorHealsLeft: me.role === "doctor" ? s.doctorHealsLeft : undefined,
      witchSaveUsed: me.role === "witch" ? s.witchSaveUsed : undefined, witchPoisonUsed: me.role === "witch" ? s.witchPoisonUsed : undefined },
  };
}
