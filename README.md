# Sketchroom

A shared whiteboard for brainstorming. Draw with a mouse, pen or finger, move objects, add text and sticky notes, and export the whole drawing as a PNG. The browser opens an editable example on the first visit. Use **Board menu → New blank local board** to start fresh.

## Run locally

Use Node.js 22.12+ and MongoDB. From the repository root, run the following commands in PowerShell.

```powershell
npm run setup
npm run build
$env:MONGODB_URI = 'mongodb://127.0.0.1:27017/sketchroom'
$env:JWT_SECRET = node -p "require('node:crypto').randomBytes(48).toString('hex')"
npm start
```

Open [localhost:5000](http://127.0.0.1:5000). The database must be running at the configured address. For persistent settings, copy [backend/.env.example](backend/.env.example) to `backend/.env.local` and fill in the URI and a random signing key. Keep the key private. Changing it signs everyone out.

For live frontend development, keep the backend running on port 5000 and run `npm start` in `whiteboard-tutorial` in another terminal. Vite proxies the API and Socket.IO. The guest editor also works with just Vite.

## Use the board

- Local boards live in the current browser profile. Clearing browser storage removes them. Use **Board menu → My boards** to switch boards or create one from the template.
- To collaborate, choose **Share**, sign in or register, and save a cloud copy. The local original stays separate. Grant access to another registered account by email, then send that person the copied link. No email is sent automatically. The owner can remove access from the same dialog.
- Use **V** to select and drag, **H** to pan, **P** for pen, **E** for eraser, **R** for rectangle, **O** for ellipse, **L** for line, **A** for arrow, **T** for text and **N** for notes. Double-click text or a note while selecting to edit it. Use Shift+Enter for a new line.
- Zoom with the wheel or the zoom controls. Use Ctrl/Cmd+Z to undo and Ctrl/Cmd+Shift+Z to redo. Select an object and press Delete to remove it.
- The server stores edits when a gesture finishes. Simultaneous changes to different objects merge. On the same object, the last saved change wins. Wait for **Saved** before closing. Cloud boards are limited to 800 KB of drawing data and 4,000 objects. Use a new board for large sessions.

## Deploy free with Render and MongoDB Atlas

The root [render.yaml](render.yaml) builds the Vite frontend and runs Express, the API and Socket.IO on a single Node web service. It needs one persistent MongoDB database. Use the free plans for a demo or personal project.

1. **Replace previously exposed credentials first.** Revoke or rotate the old database user's password in Atlas and review who has database access. Removing a file from the current version leaves earlier commits intact. See [GitHub's guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
2. Push the updated files, including both lockfiles and `render.yaml`, to a GitHub branch. Review the diff for secrets first. The original repository revision lacks the Blueprint.
3. In [MongoDB Atlas](https://www.mongodb.com/docs/atlas/getting-started/), create a **Free** cluster and a dedicated database user with read/write permission for the `sketchroom` database. Under **Connect → Drivers**, copy the connection string and put `/sketchroom` before its query string. Percent-encode special characters in the username and password. Keep the URI out of Git.
4. In the [Render dashboard](https://dashboard.render.com/), choose **New → Blueprint**. Connect the repository and choose the updated branch. Confirm the single web service uses **Free**. Enter the private connection string when prompted for `MONGODB_URI`. Render generates `JWT_SECRET` from the [Blueprint](https://render.com/docs/blueprint-spec). No frontend secrets or separate domain settings are needed.
5. Once the service exists, open its **Connect → Outbound** panel and add the [listed IP ranges](https://render.com/docs/outbound-ip-addresses) to the Atlas project IP access list. These ranges can be shared with other Render customers, so keep the database user narrowly scoped. If the initial connection timed out, redeploy after the rules take effect.
6. Open `https://<your-service>.onrender.com/healthz` and check for `OK`. Open the app, then try sharing with a second account in a private browser window. Verify a drawing in both windows, refresh and remove access.

[Render Free](https://render.com/docs/free) provides 750 instance hours per workspace per month. It sleeps after 15 minutes without inbound traffic and can take about a minute to wake. It supports [WebSockets](https://render.com/docs/websocket). Keep to one instance because rooms and presence live in memory. Files on the service are ephemeral. Check [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) and both providers' usage dashboards to stay within the free allowances. Registration is open and email ownership is unverified. Use test data for demos.

## Verify changes

```powershell
npm run build
$env:TEST_MONGO_PORT = '27017'
npm test
```

The integration test creates a randomly named disposable database on the specified loopback port and removes it afterward. It covers sign-in, permissions, concurrent edits, persistence, revocation and deletion. Without `TEST_MONGO_PORT`, only the validation and compatibility tests run.
