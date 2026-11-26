// REAL multiplayer smoke test: needs the server running + real Supabase keys in env.
// Creates 6 real Supabase users, opens 6 real WebSocket clients, plays through lobby -> start,
// and verifies every client sees ONLY its own role (wolves also see wolf teammates).
import { createClient } from "@supabase/supabase-js";
import { io } from "socket.io-client";

const url = process.env.SUPABASE_URL!, srv = process.env.SUPABASE_SERVICE_ROLE_KEY!, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const server = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";
const admin = createClient(url, srv), pub = createClient(url, anon);
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const emit = (s: any, ev: string, ...a: unknown[]) => new Promise<any>(res => s.emit(ev, ...a, res));

const run = Date.now(); const clients: any[] = []; const views: Record<string, any> = {};
for (let i = 0; i < 6; i++) {
  const email = `smoke${run}_${i}@example.com`, password = "Smoke-" + run;
  const c = await admin.auth.admin.createUser({ email, password, email_confirm: true }); if (c.error) throw c.error;
  const s = await pub.auth.signInWithPassword({ email, password }); if (s.error) throw s.error;
  const sock = io(server, { auth: { token: s.data.session!.access_token, name: "Smoke" + i }, forceNew: true });
  sock.on("state", v => (views[c.data.user.id] = v)); clients.push({ sock, id: c.data.user.id });
}
await wait(1500);
const created = await emit(clients[0].sock, "room:create", { isPublic: false, max: 6 }); if (created.error) throw new Error(created.error);
for (let i = 1; i < 6; i++) { const j = await emit(clients[i].sock, "room:join", created.code); if (j.error) throw new Error(j.error); await emit(clients[i].sock, "room:ready", true); }
const st = await emit(clients[0].sock, "room:start"); if (st.error) throw new Error(st.error);
await wait(1000);
for (const c of clients) {
  const v = views[c.id]; if (!v) throw new Error("no state for " + c.id);
  const known = v.players.filter((p: any) => p.role);
  const wolf = ["werewolf", "ghost"].includes(v.me.role);
  if (!wolf && known.length !== 1) throw new Error("LEAK: villager-side client sees " + known.length + " roles");
  if (wolf && known.some((p: any) => !["werewolf", "ghost"].includes(p.role))) throw new Error("LEAK: wolf sees non-wolf role");
}
console.log("OK: 6 real clients, lobby -> start, no role leaks");
clients.forEach(c => c.sock.disconnect()); process.exit(0);
