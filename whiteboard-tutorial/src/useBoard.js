import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { starter } from "./starter";
import { uid } from "./drawing";

export const session = JSON.parse(localStorage.getItem("sketchroom.session") || "null");
export const boardId = location.pathname.slice(1);
export const localId = location.hash.slice(1) || "home";
const key = id => "sketchroom.local." + id;
const readLocal = () => JSON.parse(localStorage.getItem(key(localId)) || "null")
  || (localId === "home" ? starter : { title: "Untitled board", elements: [] });

export function localList() {
  return Object.keys(localStorage).filter(k => k.startsWith(key("")))
    .map(k => ({ id: k.slice(key("").length), title: JSON.parse(localStorage.getItem(k)).title }));
}

export function openLocal(id = uid(), board = { title: "Untitled board", elements: [] }) {
  if (!localStorage.getItem(key(id))) localStorage.setItem(key(id), JSON.stringify(board));
  if (!boardId) {
    history.replaceState(null, "", "/#" + id);
    location.reload();
  } else location.assign("/#" + id);
}

export async function api(path, method = "GET", body) {
  const response = await fetch("/api/" + path, {
    method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + session?.token },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Server unavailable. Try again shortly.");
  return data;
}

function apply(items, { put, remove }) {
  const map = new Map(items.map(e => [e.id,e]));
  remove.forEach(id => map.delete(id));
  put.forEach(e => map.set(e.id,e));
  return [...map.values()];
}

export function useBoard() {
  const [board, setBoard] = useState(() => boardId ? null : readLocal());
  const [error, setError] = useState("");
  const [online, setOnline] = useState(false);
  const [count, setCount] = useState(1);
  const [peers, setPeers] = useState({});
  const [pending, setPending] = useState(0);
  const socket = useRef();
  const queue = useRef([]);
  const history = useRef({ undo: [], redo: [] }).current;
  const retry = useRef();
  const current = useRef(board);

  function show(value) {
    current.current = value;
    setBoard(value);
  }

  useEffect(() => {
    if (boardId) return;
    try {
      localStorage.setItem(key(localId), JSON.stringify(board));
      setError("");
    } catch {
      setError("Local storage full. Export your work.");
    }
  }, [board]);

  useEffect(() => {
    if (!boardId || !session) return;
    const client = io({ auth: { id: boardId, token: session.token } });
    socket.current = client;
    let revision, sending = false, ready = false, epoch = 0, base;
    const refresh = () => client.disconnect().connect();
    function renderChanges() {
      show({ ...base, elements: queue.current.reduce(apply, base.elements) });
    }
    function flush() {
      if (sending || !ready || !queue.current.length) return;
      sending = true;
      const attempt = epoch;
      client.timeout(12000).emit("edit", queue.current[0], (err, result) => {
        if (attempt !== epoch) return;
        sending = false;
        if (err) return refresh();
        if (result.error) return setError(result.error);
        const sent = queue.current.shift();
        setPending(queue.current.length);
        if (result.revision !== revision+1) return refresh();
        revision++;
        base.elements = apply(base.elements, sent);
        renderChanges();
        flush();
      });
    }
    retry.current = flush;
    client.on("load", data => {
      base = data;
      revision = data.revision;
      ready = true;
      setOnline(true);
      setError("");
      renderChanges();
      flush();
    });
    client.on("patch", patch => {
      if (!ready || patch.revision <= revision) return;
      if (patch.revision !== revision+1) return refresh();
      revision++;
      base.elements = apply(base.elements, patch);
      // A local undo must never roll back a later change to the same object.
      const touched = new Set([...patch.remove, ...patch.put.map(e => e.id)]);
      for (const side of ["undo","redo"]) history[side] = history[side].filter(change =>
        !change.put.some(e => touched.has(e.id)) && !change.remove.some(id => touched.has(id)));
      renderChanges();
    });
    client.on("title", title => {
      if (base) { base.title = title; renderChanges(); }
    });
    client.on("presence", setCount);
    client.on("cursor", p => setPeers(prev => ({...prev,[p.id]:p})));
    client.on("left", id => setPeers(prev => {
      const next = {...prev};
      delete next[id];
      return next;
    }));
    client.on("connect_error", err => setError(err.message === "Access denied."
      ? "Access denied. Ask the owner to share this board or sign in again." : "Connection failed. Retrying…"));
    client.on("disconnect", reason => {
      epoch++;
      ready = sending = false;
      setPeers({});
      setOnline(false);
      if (reason === "io server disconnect") setError("Access ended. Sign in or check with the owner.");
    });
    return () => { client.removeAllListeners(); client.disconnect(); };
  }, [history]);

  useEffect(() => {
    if (!pending) return;
    const warn = e => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  function commit(put, remove = [], side = "edit") {
    if (!put.length && !remove.length) return;
    const items = current.current.elements;
    const touched = new Set([...remove, ...put.map(e => e.id)]);
    const before = items.filter(e => touched.has(e.id));
    const stack = side === "undo" ? history.redo : history.undo;
    if (side === "edit") history.redo = [];
    stack.push({ put: before, remove: put.filter(e => !before.some(b => b.id === e.id)).map(e => e.id) });
    if (stack.length > 100) stack.shift();
    const patch = {put, remove};
    show({ ...current.current, elements: apply(items, patch) });
    if (boardId) {
      queue.current.push(patch);
      setPending(queue.current.length);
      retry.current();
    }
  }

  function undo(side) {
    const change = history[side].pop();
    if (change) commit(change.put, change.remove, side);
  }

  async function rename(title) {
    if (boardId) await api("canvas/rename/" + boardId, "PUT", { title });
    else show({ ...current.current, title });
  }

  const cursor = p => { if (online) socket.current.volatile.emit("cursor", p); };
  return { board, commit, undo, history, rename, online, pending, count, peers, cursor, error,
    retry: () => { setError(""); if (online) retry.current(); else socket.current?.connect(); } };
}
