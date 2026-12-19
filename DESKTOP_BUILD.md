# Building voxlshape Yourself (Web & Windows `.exe`)

**voxlshape** uses a hybrid **React + Three.js + Tauri v2 (Rust)** setup:
- The **web app** runs in any modern browser (`npm run dev` / `npm run build`).
- The **Windows `.exe`** wraps the same frontend inside Windows' built-in WebView2 runtime (~6–10 MB binary, no bundled Chromium) alongside a multi-threaded Rust (`rayon`) core and native Windows Save dialogs.

---

## Option A: Automated `.exe` Build & Release on GitHub (Recommended)

You do **not** need Rust or Visual Studio installed on your computer.

### 1. Push this repository to GitHub
Connect and push the project to a new GitHub repository (from the AI Studio **GitHub** button or via `git push`).

### 2. Publish a downloadable Release (`.exe` files)
Create and push a version tag starting with `v`:

```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions (`.github/workflows/build-windows-exe.yml`) will automatically:
1. Install Node.js 22 and Rust stable on `windows-latest`.
2. Build the frontend (`dist/`) and compile the Tauri v2 release binary (`src-tauri/`).
3. Publish a **GitHub Release** with both binaries attached:
   - **`voxlshape_1.0.0_x64-setup.exe`** — Standard NSIS installer (`currentUser` mode, no admin rights required).
   - **`voxlshape.exe`** — Single portable standalone executable.

### Manual Test Build (Without Creating a Release)
1. Open the **Actions** tab on GitHub.
2. Select **Build Windows .exe**.
3. Click **Run workflow**.
4. When it completes (~3–5 minutes), download either artifact from the run page:
   - `voxlshape-windows-installer`
   - `voxlshape-portable-exe`

---

## Option B: Build Locally on Windows 10 / 11

### Prerequisites
1. **Node.js 20+** — https://nodejs.org/
2. **Rust toolchain (`rustup`)** — https://rustup.rs/ (choose the default `x86_64-pc-windows-msvc` target)
3. **Visual Studio C++ Build Tools** — https://visualstudio.microsoft.com/visual-cpp-build-tools/
   - Check the **Desktop development with C++** workload during install.
4. **Microsoft Edge WebView2 Runtime** — pre-installed on Windows 11 and most Windows 10 installs.

### Build Commands
Open PowerShell or Command Prompt in the project root:

```bash
npm install
npm run lint           # Optional: verify TypeScript types
npm run desktop:dev    # Launch live desktop app in dev mode
npm run desktop:build  # Compile optimized release binaries
```

### Where the `.exe` Files Appear
- **Portable standalone `.exe`:**
  `src-tauri/target/release/voxlshape.exe`
- **Windows installer `.exe`:**
  `src-tauri/target/release/bundle/nsis/voxlshape_1.0.0_x64-setup.exe`

---

## Option C: Build the Web Version Only

```bash
npm install
npm run build
npm run preview   # Preview the production build locally
```

The static output is written to `dist/` and can be hosted on GitHub Pages, Netlify, Vercel, or any static file server.

---

## Troubleshooting

- **Windows SmartScreen warning on unsigned `.exe`**: Click **More info → Run anyway** for self-built or community builds that are not code-signed with a paid Authenticode certificate.
- **`link.exe` not found during Cargo build**: Make sure **Desktop development with C++** is installed in Visual Studio Build Tools, then restart your terminal.
- **Updating the version number**: Update `"version"` in both `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` before creating a new `v*` Git tag.
