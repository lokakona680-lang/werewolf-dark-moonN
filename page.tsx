"use client";
import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { motion } from "framer-motion";
import { supabase } from "../lib/supabase";

type Member = { id: string; name: string; ready: boolean; connected: boolean };
type Lobby = { code: string; hostId: string; max: number; status: string; members: Member[] };
type View = { phase: string; me: { id: string; role: string; alive: boolean }; players: { id: string; name: string; alive: boolean; role?: string }[] };

const btn = "rounded-xl px-4 py-3 font-semibold bg-moon text-white active:scale-95 transition disabled:opacity-40";
const input = "w-full rounded-xl bg-black/40 border border-gold/30 px-4 py-3 text-base";

export default function Home() {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [name, setName] = useState("");
  const [uid, setUid] = useState<string>(""); const [msg, setMsg] = useState("");
  const [lobby, setLobby] = useState<Lobby | null>(null); const [view, setView] = useState<View | null>(null);
  const [code, setCode] = useState(""); const [max, setMax] = useState(8); const [pub, setPub] = useState(false);
  const sock = useRef<Socket | null>(null);

  async function connect(token: string, n: string) {
    sock.current?.disconnect();
    const s = io(process.env.NEXT_PUBLIC_SERVER_URL!, { auth: { token, name: n } });
    s.on("lobby", setLobby); s.on("state", setView); s.on("connect_error", e => setMsg(e.message));
    sock.current = s;
  }
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user; if (!u) return;
      setUid(u.id); const n = u.user_metadata?.name ?? "Player"; setName(n); connect(data.session!.access_token, n);
    });
    return () => { sock.current?.disconnect(); };
  }, []);

  async function auth(mode: "in" | "up") {
    setMsg("");
    const r = mode === "up" ? await supabase.auth.signUp({ email, password: pw, options: { data: { name } } }) : await supabase.auth.signInWithPassword({ email, password: pw });
    if (r.error) return setMsg(r.error.message);
    if (!r.data.session) return setMsg("Check your email to confirm, then sign in.");
    setUid(r.data.user!.id); const n = r.data.user!.user_metadata?.name ?? name; setName(n); connect(r.data.session.access_token, n);
  }
  const emit = (ev: string, ...a: unknown[]) => sock.current?.emit(ev, ...a, (r: { error?: string }) => { if (r?.error) setMsg(r.error); else setMsg(""); });
  async function out() { await supabase.auth.signOut(); sock.current?.disconnect(); setUid(""); setLobby(null); setView(null); }

  const me = lobby?.members.find(m => m.id === uid);
  return (
    <main className="mx-auto max-w-md p-5 space-y-4">
      <motion.h1 initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-3xl font-bold text-gold text-center">WEREWOLF: DARK MOON</motion.h1>
      {msg && <p className="text-red-400 text-sm text-center">{msg}</p>}

      {!uid && (<div className="space-y-3">
        <input className={input} placeholder="Player name" value={name} onChange={e => setName(e.target.value)} />
        <input className={input} placeholder="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
        <input className={input} placeholder="Password" type="password" value={pw} onChange={e => setPw(e.target.value)} />
        <div className="flex gap-2"><button className={btn + " flex-1"} onClick={() => auth("in")}>Sign in</button><button className={btn + " flex-1 bg-plum"} onClick={() => auth("up")}>Sign up</button></div>
      </div>)}

      {uid && !lobby && (<div className="space-y-3">
        <p className="text-center">Hi {name}</p>
        <div className="flex gap-2 items-center"><label>Players</label><input className={input} type="number" min={6} max={20} value={max} onChange={e => setMax(+e.target.value)} />
          <label className="whitespace-nowrap"><input type="checkbox" checked={pub} onChange={e => setPub(e.target.checked)} /> Public</label></div>
        <button className={btn + " w-full"} onClick={() => emit("room:create", { isPublic: pub, max })}>CREATE ROOM</button>
        <div className="flex gap-2"><input className={input} placeholder="ROOM CODE" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
          <button className={btn} onClick={() => emit("room:join", code)}>JOIN</button></div>
        <button className="text-sm underline w-full" onClick={out}>Sign out</button>
      </div>)}

      {lobby && !view && (<div className="space-y-3">
        <p className="text-center text-2xl tracking-widest text-gold">{lobby.code}</p>
        <ul className="space-y-2">{lobby.members.map(m => (
          <li key={m.id} className="flex justify-between rounded-xl bg-black/40 px-4 py-3"><span>{m.name}{m.id === lobby.hostId && " 👑"}</span>
            <span>{!m.connected ? "offline" : m.ready || m.id === lobby.hostId ? "ready" : "..."}</span></li>))}</ul>
        <p className="text-center text-sm">{lobby.members.length}/{lobby.max}</p>
        {uid !== lobby.hostId && <button className={btn + " w-full"} onClick={() => emit("room:ready", !me?.ready)}>{me?.ready ? "Not ready" : "Ready"}</button>}
        {uid === lobby.hostId && <button className={btn + " w-full"} onClick={() => emit("room:start")}>START MATCH</button>}
        <button className="text-sm underline w-full" onClick={() => { emit("room:leave"); setLobby(null); }}>Leave room</button>
      </div>)}

      {view && (<div className="space-y-3">
        <p className="text-center">Your role: <b className="text-gold">{view.me.role}</b> · phase: {view.phase}</p>
        <ul className="grid grid-cols-2 gap-2">{view.players.map(p => (
          <li key={p.id} className={"rounded-xl bg-black/40 p-3 " + (p.alive ? "" : "opacity-40 line-through")}>{p.name}{p.role && <small className="block text-gold">{p.role}</small>}</li>))}</ul>
      </div>)}
    </main>
  );
}
