import { createServer } from "node:http";
import { Server, Socket } from "socket.io";
import { createClient } from "@supabase/supabase-js";
import * as E from "./engine.ts";
import type { Room } from "./rooms.ts";
import { Rooms } from "./rooms.ts";

const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const http = createServer((_, res) => { res.writeHead(200); res.end("ok"); });
const io = new Server(http, { cors: { origin: process.env.CLIENT_ORIGIN } });
const rooms = new Rooms();
const sockets = new Map<string, string>(); // userId -> socket.id (one live socket per user)

function push(r: Room) {
  for (const m of r.members) {
    const sid = sockets.get(m.id); if (!sid) continue;
    io.to(sid).emit("lobby", rooms.lobbyView(r));
    if (r.game) io.to(sid).emit("state", E.viewFor(r.game, m.id)); // redacted per player, never raw state
  }
}

// Authenticate every connection with the Supabase JWT; userId comes from the token, never from the client.
io.use(async (socket, next) => {
  const { data, error } = await admin.auth.getUser(String(socket.handshake.auth?.token ?? ""));
  if (error || !data.user) return next(new Error("unauthorized"));
  (socket.data as any).user = { id: data.user.id, name: String(socket.handshake.auth?.name ?? "Player").slice(0, 20) };
  next();
});

type Ack = (r: { error?: string; code?: string }) => void;
function guard(socket: Socket, ack: Ack, fn: () => Room | undefined) {
  try { const r = fn(); if (r) push(r); ack({ code: r?.code }); } catch (e) { ack({ error: (e as Error).message }); }
}

io.on("connection", socket => {
  const user = (socket.data as any).user as { id: string; name: string };
  sockets.set(user.id, socket.id);
  const existing = rooms.byUser.get(user.id);
  if (existing) { try { push(rooms.join(existing, user)); } catch {} } // automatic reconnect

  socket.on("room:create", (o: { isPublic: boolean; max: number }, ack: Ack) => guard(socket, ack, () => rooms.create(user, o)));
  socket.on("room:join", (code: string, ack: Ack) => guard(socket, ack, () => rooms.join(String(code), user)));
  socket.on("room:ready", (v: boolean, ack: Ack) => guard(socket, ack, () => rooms.setReady(user.id, !!v)));
  socket.on("room:leave", (ack: Ack) => guard(socket, ack, () => rooms.leave(user.id)));
  socket.on("room:start", (ack: Ack) => guard(socket, ack, () => rooms.start(user.id)));
  socket.on("room:list", (ack: (l: unknown) => void) => ack(rooms.publicList()));
  socket.on("night", (a: E.NightActions, ack: Ack) => guard(socket, ack, () => {
    const r = rooms.rooms.get(rooms.byUser.get(user.id) ?? ""); if (!r?.game) throw new Error("no game");
    E.submitNight(r.game, user.id, a); return r;
  }));
  socket.on("vote", (t: string, ack: Ack) => guard(socket, ack, () => {
    const r = rooms.rooms.get(rooms.byUser.get(user.id) ?? ""); if (!r?.game) throw new Error("no game");
    E.castVote(r.game, user.id, String(t)); return r;
  }));
  socket.on("disconnect", () => {
    if (sockets.get(user.id) === socket.id) sockets.delete(user.id);
    const r = rooms.disconnect(user.id); if (r && rooms.rooms.has(r.code)) push(r);
  });
});

http.listen(Number(process.env.PORT ?? 4000), () => console.log("server up"));
