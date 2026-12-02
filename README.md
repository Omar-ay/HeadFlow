# HeadFlow

**Version 1.0.0** · Open-source under the MIT License

Open-source Windows desktop pump head and hydraulic pipe sizing calculator built with React, TypeScript, Vite, and Tauri v2. HeadFlow runs 100% locally and offline on your machine with zero backend dependencies, zero accounts, and zero telemetry.

---

## Key Features

- **Interactive Hydraulic Workspace**: Build closed-loop pipe runs, fittings, valves, equipment items, and section dividers with color-coded rows, freeze toggles, and parent-child quantity linking.
- **Pipe Sizing & Minor Losses**: Includes 1-click and bulk pipe auto-sizing with configurable friction limits, plus `K`-factor, flow coefficient (`Kv` and `Cv`), direct datasheet pressure drop (`ΔP`), and butterfly valve opening angle (`10°` to `90°`).
- **Equipment Hookup Kits & Riser Generator**: Insert standard plant/terminal equipment hookup assemblies and multi-floor risers with automatic transition fittings.
- **Flexible SI & US Units**: Switch seamlessly between SI (`L/s` or `m³/h`, `kPa` or `bar`, `m`, `mm`) and US (`GPM`, `psi`, `ft`, `in`) unit systems.
- **Excel-Style Search, Filter & Drag-Reorder**: Live tokenized workspace search, multi-select facet filters, sorting, and smooth pointer drag-and-drop row reordering.
- **Professional Exports**:
  - **Excel (`.xlsx`)**: Multi-sheet calculation workbook with live cross-sheet formulas reconciling every schedule to Net and Design TDH.
  - **PDF (`.pdf`)**: Selective A4 landscape engineering calculation report.
- **100% Local & Private**: All calculations and project saves (`localStorage` and `.headflow.json` files) stay strictly on your machine.

---

## Download & Install (Windows)

1. Go to the [Releases](https://github.com/Omar-ay/headflow/releases) page.
2. Download the Windows installer (`.msi`).
3. Run the installer. HeadFlow runs on Windows 10 and Windows 11 using Microsoft Edge WebView2 (the installer includes the WebView2 bootstrapper if needed). Note: HeadFlow v1.0.0 is open-source and unsigned, so Windows may show an "Unknown publisher" prompt during installation.

---

## Build from Source

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer (includes `npm`)
- [Rust](https://www.rust-lang.org/tools/install) stable toolchain and Visual Studio C++ Build Tools (for native Tauri v2 desktop builds)

### Setup & Build

1. **Clone this repository**:
   ```bash
   git clone https://github.com/Omar-ay/headflow.git
   cd headflow
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Run or build**:
   - **Desktop development mode** (Tauri + Vite hot reload):
     ```bash
     npm run tauri:dev
     ```
   - **Build Windows installer** (`.msi` in `src-tauri/target/release/bundle/msi/`):
     ```bash
     npm run tauri:build
     ```
   - **Browser UI development mode**:
     ```bash
     npm run dev
     ```

---

## Development Scripts

| Script | Description |
|--------|-------------|
| `npm run tauri:dev` | Launch the Tauri v2 desktop app in development mode |
| `npm run tauri:build` | Build native Windows `.msi` installer |
| `npm run dev` | Start the Vite browser development server |
| `npm run build` | Type-check and build production assets to `dist/` |
| `npm run typecheck` | Run TypeScript strict type-checking (`tsc -b --noEmit`) |
| `npm run test` | Run all Vitest unit and exporter test suites |

---

## Engineering Disclaimer

Calculated values are intended for preliminary hydraulic sizing and engineering assistance only. Final pump selection and system design must be verified by a qualified engineer against manufacturer submittals and project specifications.

---

## Author & Contact

- **Made by**: Eng. Omar Ayyash
- **Email**: [omar.m.ayyash@outlook.com](mailto:omar.m.ayyash@outlook.com)
- **GitHub**: [https://github.com/Omar-ay](https://github.com/Omar-ay)
- **LinkedIn**: [https://www.linkedin.com/in/omar-m-ayyash](https://www.linkedin.com/in/omar-m-ayyash)

---

## License

Released under the [MIT License](LICENSE). Copyright © 2026 Omar Ayyash.
