# Shared project preview

User requirement: all chats for this project must show their latest combined mobile changes in one shared local preview. Do not replace another chat's changes with an older checkout or release.

- Canonical source: `E:\JahanBastan\frontend`.
- Canonical preview: `http://localhost:3100`.
- Reuse the existing Next development server from that directory. Check the port owner and command line before starting or restarting anything. Do not start a competing server or forward port 3100 to the production server.
- Standard launcher, from the project root: `& .\.tools\start-local-preview.ps1`. It reuses the shared Next server and supervises both Next and the backend tunnel. Do not start a second unmanaged Next process.
- Backend connection: `http://127.0.0.1:18000/api/v1`, supplied through the existing SSH tunnel. Preserve the environment configuration and other chats' work.
- If that tunnel disconnects, run `.tools/keep-backend-tunnel.ps1` from the project root. It reconnects the existing SSH destination, reuses an occupied port, and prevents duplicate supervisors with a mutex. Check for the running supervisor before launching another process.
- The supervisor probes the real API, not only the listening port, and replaces only this project's SSH tunnel after repeated failures. Next restarts archive the previous `.next-local` cache only while port 3100 is free; at most two generated-cache archives are retained. Logs are in `.tools/logs`.
- Development API reads have a bounded retry for temporary tunnel outages. Do not introduce stale-price caches or convert upstream connection failures into a genuine tour 404.
- All UI changes are mobile-only (the existing breakpoint is below 640px), unless the user explicitly requests desktop changes.
- Edit the shared source, preserve unrelated working changes, and use hot reload. Before reporting completion, verify the changed route on port 3100 in mobile view. Reload an already-open tab when needed; never claim an old tab automatically updated without checking.
- Development preview must not serve old production PWA/offline caches. Preserve the existing development service-worker cleanup. Never clear authentication, local storage, or unrelated site data to refresh a preview.
- When changing shared files or the preview process, coordinate with the other project chats when the user has authorized messaging them. Do not publish or deploy the local changes unless requested.
