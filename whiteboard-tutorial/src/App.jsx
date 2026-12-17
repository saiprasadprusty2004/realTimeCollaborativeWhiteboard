import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, Cloud, Copy, Download, FolderOpen, HardDrive, LogOut,
  Menu, Pencil, Plus, Share2, Trash2, Users, X, ArrowRight, UserRound, FilePlus2 } from "lucide-react";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/kalam/latin-400.css";
import "@fontsource/kalam/latin-700.css";
import "./index.css";
import Board, { Button } from "./Board";
import { api, boardId, localId, localList, openLocal, session, useBoard } from "./useBoard";
import { starter } from "./starter";
import { exportPNG } from "./drawing";

function logout() {
  localStorage.removeItem("sketchroom.session");
  location.assign("/");
}

function Dialog({state,modal,open,close}) {
  const { board, commit, rename } = state;
  const { type, data } = modal;
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  const [list,setList] = useState([]);
  const dialog = useRef();
  const owner = boardId && board?.owner === session?.id;
  const login = type === "login" || type === "register";
  const register = type === "register";
  const titles = { login:"Sign in", register:"Create an account", boards:"Your boards", share:"Share board",
    rename:"Rename board", write:data?.type==="NOTE"?"Sticky note":"Text", delete:"Delete board?", clear:"Clear board?" };
  useEffect(() => {
    dialog.current.showModal();
    dialog.current.querySelector("input, textarea")?.focus();
    if (type === "boards" && session) api("canvas/list").then(setList).catch(e => setError(e.message));
    if (type === "share" && owner) api("canvas/members/"+boardId).then(setList).catch(e => setError(e.message));
  }, [type,owner]);

  async function run(fn) {
    setError(""); setMessage(""); setBusy(true);
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const create = async (content = {}) => {
    const result = await api("canvas/create","POST",content);
    location.assign("/"+result.canvasId+(content.elements?"#share":""));
  };
  function submit(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const form = e.currentTarget;
    run(async () => {
      if (login) {
        const user = await api("users/"+type,"POST",fields);
        localStorage.setItem("sketchroom.session",JSON.stringify(user));
        if (!boardId) sessionStorage.setItem("afterLogin",data || "boards");
        location.reload();
      } else if (type === "share") {
        await api("canvas/share/"+boardId,"PUT",fields);
        setMessage("Access granted. Send them the board link.");
        form.reset();
        setList(await api("canvas/members/"+boardId));
      } else if (type === "write") {
        if (!fields.text.trim()) throw new Error("Enter some text.");
        commit([{ ...data,text:fields.text.trim() }]);
        close();
      } else if (type === "rename") {
        if (!fields.title.trim()) throw new Error("Enter a name.");
        await rename(fields.title.trim());
        close();
      } else if (type === "delete") {
        if (data._id) await api("canvas/delete/"+data._id,"DELETE");
        else localStorage.removeItem("sketchroom.local."+data.id);
        if (data._id === boardId || (!boardId && data.id === localId)) location.assign("/");
        else open("boards");
      } else if (type === "clear") {
        commit([],board.elements.map(e => e.id)); close();
      }
    });
  }

  return <dialog ref={dialog} onCancel={close} onClick={e => { if (e.target===dialog.current) close(); }}>
    <div className="dialog-body">
      <div className="row"><h2>{titles[type]}</h2><Button label="Close" onClick={close}><X/></Button></div>
      {login && <><p>Save boards to your account and draw with others.</p>
        <form onSubmit={submit}>
          <label>Email<input type="email" name="email" autoComplete="email" required/></label>
          <label>Password<input type="password" name="password" minLength={register?8:1}
            placeholder={register?"At least 8 characters":""} autoComplete={register?"new-password":"current-password"} required/></label>
          <button className="primary" disabled={busy}>{titles[type]}<ArrowRight/></button>
        </form>
        <button className="link" onClick={() => open(register?"login":"register",data)}>
          {register?"Already registered? Sign in":"New here? Create an account"}</button></>}
      {type==="boards" && <>
        <div className="actions">
          <button className="primary" disabled={busy} onClick={() => run(() => session?create():openLocal())}><Plus/>New board</button>
          <button className="soft" onClick={() => run(() => openLocal(undefined,starter))}>Brainstorm template</button>
        </div>
        {session && <><h3>Cloud boards</h3>{!list.length && <p>No boards yet.</p>}
          {list.map(b => <div className="row" key={b._id}>
            <a href={"/"+b._id}><Cloud/>{b.title || "Untitled board"}{b.owner!==session.id && " (shared)"}</a>
            {b.owner===session.id && <Button label="Delete" onClick={() => open("delete",b)}><Trash2/></Button>}
          </div>)}</>}
        <h3>On this device</h3>
        {localList().map(b => <div className="row" key={b.id}>
          <button className="board-name" onClick={() => openLocal(b.id)}><HardDrive/>{b.title}</button>
          <Button label="Delete" onClick={() => open("delete",b)}><Trash2/></Button>
        </div>)}
        {session && <button className="link" onClick={logout}><LogOut/>Sign out of {session.email}</button>}
      </>}
      {type==="share" && (!session ? <>
        <p>Sign in to save a cloud copy and invite others. Your local board stays on this device.</p>
        <button className="primary full" onClick={() => open("login","share")}>Sign in to share</button>
      </> : !boardId ? <>
        <p>Save a copy of “{board.title}” to your account, then invite people by email.</p>
        <button className="primary full" disabled={busy} onClick={() => run(() => create(board))}>Save cloud copy</button>
      </> : <>
        <p>Only people with access can use this link.</p>
        <button className="soft full" onClick={() => run(async () => {
          await navigator.clipboard.writeText(location.origin+"/"+boardId);
          setMessage("Link copied.");
        })}><Copy/>Copy board link</button>
        {owner && <>
          <form onSubmit={submit}>
            <label>Give a registered user editing access<input name="email" type="email" placeholder="name@example.com" required/></label>
            <button className="primary" disabled={busy}>Grant access</button>
          </form>
          {list.map(m => <div key={m._id} className="row">{m.email}
            <Button label="Remove access" onClick={() => run(async () => {
              await api("canvas/unshare/"+boardId,"PUT",{userIdToRemove:m._id});
              setList(list.filter(x => x!==m));
            })}><X/></Button></div>)}
        </>}
      </>)}
      {["write","rename","delete","clear"].includes(type) && <form onSubmit={submit}>
        {type==="write" && <textarea name="text" aria-label="Text" defaultValue={data.text} maxLength={data.type==="NOTE"?160:2000}
          onKeyDown={e => {if(e.key==="Enter" && !e.shiftKey) {e.preventDefault(); e.target.form.requestSubmit();}}}
          placeholder="Type here. Shift + Enter for a new line." required/>}
        {type==="rename" && <input aria-label="Board name" name="title" defaultValue={board.title} maxLength={80} required/>}
        {type==="delete" && <p>“{data.title}” will be permanently deleted.</p>}
        {type==="clear" && <p>Remove all items from this board? You can undo this action.</p>}
        <button disabled={busy} className="primary">{type==="delete"?"Delete":type==="clear"?"Clear board":"Save"}</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  </dialog>;
}

function App() {
  const state = useBoard();
  const {board, online, pending, error, count} = state;
  const [menu,setMenu] = useState(false);
  const [modal,setModal] = useState(() => {
    const type = sessionStorage.getItem("afterLogin");
    sessionStorage.removeItem("afterLogin");
    if (boardId && !session) return {type:"login"};
    if (boardId && location.hash==="#share") {
      history.replaceState(null,"",location.pathname);
      return {type:"share"};
    }
    return type ? {type} : null;
  });
  function open(type,data) { setMenu(false); setModal({type,data}); }
  const showMenu = () => setMenu(!menu);
  const status = error ? "Unsaved" : !boardId ? "Saved locally" : !online ? "Reconnecting…" : pending ? "Saving…" : "Saved";
  return <main>
    {board ? <Board state={state} modal={modal || menu} open={open}/> :
      <div className="loading">{error || (session?"Opening board…":"Sign in to open this board.")}
        <a href="/">Open local board</a></div>}
    {menu && <div className="scrim" onClick={showMenu}/>}
    <header>
      <div className="panel brand">
        <Button label="Board menu" onClick={showMenu}><Menu/></Button>
        <img src="/mark.svg" width="32" alt="Sketchroom"/>
        <button className="title" onClick={showMenu}><strong>{board?.title || "Sketchroom"}</strong><ChevronDown size={16}/></button>
        <i/><Button className="saved" label={status} onClick={() => open("boards")}>
          {boardId?<Cloud/>:<Check/>}<span>{status}</span></Button>
      </div>
      <div className="actions">
        {online && <span className="panel count" title="Connected participants"><Users/>{count}</span>}
        {session ? <Button label="Account and boards" className="panel avatar" onClick={() => open("boards")}>{session.email[0].toUpperCase()}</Button>
          : <button className="panel login" aria-label="Sign in" onClick={() => open("login")}><UserRound/><span>Sign in</span></button>}
        <Button label="Export PNG" className="panel download" disabled={!board?.elements.length}
          onClick={() => exportPNG(board.elements, board.title)}><Download/></Button>
        <button className="primary share" disabled={!board} onClick={() => open("share")}><Share2/>Share</button>
      </div>
    </header>
    {menu && <div className="panel menu">
      <button onClick={() => open("boards")}><FolderOpen/>My boards</button>
      <button onClick={() => openLocal()}><FilePlus2/>New blank local board</button>
      {board && (!boardId || session?.id===board.owner) && <button onClick={() => open("rename")}><Pencil/>Rename board</button>}
      <button disabled={!board?.elements.length} onClick={() => open("clear")}><Trash2/>Clear board</button>
      {session && <button onClick={logout}><LogOut/>Sign out</button>}
    </div>}
    {board && error && <button className="panel warning" onClick={state.retry}>{error} · Retry</button>}
    {modal && (board || ["login","register","boards"].includes(modal.type)) &&
      <Dialog key={modal.type} state={state} modal={modal} open={open} close={() => setModal(null)}/>}
  </main>;
}

createRoot(document.getElementById("root")).render(<App/>);
