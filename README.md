# FNIRSI 2C23T Studio ⚡🔬

> **Unified Windows Desktop Studio, Companion Suite & NeoScope-2C23T Firmware Monorepo for the FNIRSI 2C23T Handheld 3-in-1 Digital Oscilloscope, Multimeter & DDS Function Generator.**

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011%20%7C%20Android-00f2fe.svg)](#)
[![License: MIT / GPLv3](https://img.shields.io/badge/License-MIT%20%2F%20GPLv3%20(firmware)-blue.svg)](LICENSE)
[![Release](https://img.shields.io/badge/Release-v1.4.5-10b981.svg)](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/tag/v1.4.5)

🇬🇧 **English** · 🇩🇪 [Deutsch](README.de.md) · 🇫🇷 [Français](README.fr.md)

---

## 📸 Screenshots & Preview

| Digital Multimeter & Data Logger | Dual-Channel Oscilloscope & Live Lab |
|:---:|:---:|
| ![Digital Multimeter & Data Logger](assets/screenshots/dmm_studio.jpg) | ![Dual-Channel Oscilloscope & Live Lab](assets/screenshots/scope_studio.jpg) |

| Arbitrary DDS Waveform Designer |
|:---:|
| ![Arbitrary DDS Waveform Designer](assets/screenshots/dds_generator.jpg) |

---

## 📖 User Manuals (PDF)

| English (`FNIRSI-2C23T_User_Manual.pdf`) | Deutsch (`FNIRSI-2C23T_Bedienungsanleitung.pdf`) |
| :---: | :---: |
| <a href="docs/FNIRSI-2C23T_User_Manual.pdf"><img src="docs/images/manual_preview_en.png" width="200" alt="FNIRSI 2C23T User Manual (English PDF)"></a> | <a href="docs/FNIRSI-2C23T_Bedienungsanleitung.pdf"><img src="docs/images/manual_preview_de.png" width="200" alt="FNIRSI 2C23T Bedienungsanleitung (German PDF)"></a> |
| [Download / View English PDF](docs/FNIRSI-2C23T_User_Manual.pdf) | [Download / View German PDF](docs/FNIRSI-2C23T_Bedienungsanleitung.pdf) |

---

## 🌟 Features

* **⚡ 10,000-Count Digital Multimeter & Data Logger (DMM Studio):**
  * Large OLED-style digital display with 12 switchable ranges (`DC V`, `AC V True-RMS`, `DC mV`, `DC A`, `AC A`, `mA/µA`, Resistance `Ω`, Capacitance `F`, Continuity 🔔, Diode `▶|`, Frequency `Hz`, Temperature `°C`).
  * Dynamic analog bargraph with scale and reactive color gradient.
  * Audible continuity buzzer directly from your PC.
  * Continuous real-time trend plot with auto-scaling, Min/Max/Avg statistics, and configurable sample rate (`100 ms` – `2 s`).
  * 1-click CSV export for spreadsheets and reports, plus automatic 5 MB telemetry log rotation (`dmm_telemetry.log` → `.old`).
* **🔬 Dual-Channel 60 FPS Oscilloscope Lab:**
  * Live hardware telemetry over USB-CDC (`CH1` yellow, `CH2` cyan/blue) with hardware ground markers and precision calibration (`12 div` horizontal, `754 / 20000` vertical factor).
  * Time/Div (`500 µs` – `10 ms`) and Volts/Div controls, `XY` mode, and `CH1 ± CH2` math trace.
  * Live FFT spectrum analyzer, phosphor persistence glow, and synchronized measurements ($V_{pp}$, $V_{rms}$, frequency).
  * Protocol bus decoders (`UART`, `I2C`, `SPI`), dual measurement cursors, and capture history with reference overlay & CSV export.
* **⚡ Arbitrary Waveform Studio (ARBT Designer):**
  * Interactive waveform editor: freehand drawing or math presets (Sine, Square, Triangle, Sawtooth, ECG pulse, Noise).
  * 1-click `.CSV` export straight to the 2C23T USB storage for the DDS signal generator.
* **📸 Live Screenshot & Capture Archive:**
  * Automatic detection of `.BMP` screenshots captured with the device's `SAVE` key.
  * Detail view, zoom, and 1-click PNG export.
* **🚀 Integrated Firmware Flasher & Stock Bootloader Recovery:**
  * 1-click channel selector switching between **NeoScope (Monorepo)** (`Daddelgreis74/fnirsi-2c23t-studio`) and upstream **OpenScope** (`rosenrot00/OpenScope-2C23T`).
  * Automatic hardware revision matching (`HW4.0` vs `<HW4.0`) with Cortex-M vector-table validation that blocks cross-hardware flashes.
  * Dedicated throttled `O_SYNC` WriteThrough transfer (`4 KiB` chunks) for reliable stock bootloader (`MENU + Power`) flashing and `V2.1.0` recovery.
* **🔌 Fast Registry COM Detection & Desktop Polish:**
  * Instant (~50–100 ms) live Windows Registry detection (`VID_2E3C` / `PID_5720`), manual `COM: Auto` / `COMx` port selector, Light & Dark themes, and keyboard shortcuts.

---

## 📜 Unified Monorepo Architecture (App + NeoScope-2C23T Firmware)

This repository unifies both components in a single monorepo with a synchronized CI/CD pipeline ([.github/workflows/build-and-release.yml](.github/workflows/build-and-release.yml)):

| Directory | Component | License | Key Highlights & Build Output |
|---|---|---|---|
| `src/`, `assets/` | **FNIRSI 2C23T Studio** (Electron Windows Desktop Suite) | MIT ([LICENSE](LICENSE)) | Live DMM/Scope/DDS lab, Firmware Flasher (`NeoScope`/`OpenScope`), Windows NSIS Setup & Portable `.exe` |
| `firmware/` | **NeoScope-2C23T** (GPLv3 fork of `OpenScope-2C23T v2026.12.5`) | GPLv3 ([firmware/LICENSE.md](firmware/LICENSE.md)) | **Procedural NeoScope-2C23T boot splash** (~1.05 KiB Flash / `0 B` RAM), faster **HW4.0 `PC9` continuity beep** (`#63`), verified **HW4.0 `0x080C0000` Bootlogo Protection** (`#61`), 1 s USB settle delay, per-capture FFT averaging, reduced Y-T redraws, and HW4 FPGA siggen protection; outputs `HW4.0` (`08007000`) & `<HW4.0` (`08008000`) `.bin` + `SHA256SUMS.txt` |

Every push or release tag (`v*`) automatically runs all Studio unit tests (`npm test`, `117` tests), all firmware sanitizer & layout tests (`make -C firmware test`), and bundles desktop installers, the Android APK, and firmware binaries into one unified GitHub Release.

---

## 🌍 Languages

The Studio interface is available in **English, Deutsch, and Français** via the top-bar language selector (saved across restarts; defaults to your OS locale or English).

* 🇬🇧 **English:** [README.md](README.md) (this file)
* 🇩🇪 **Deutsch:** [README.de.md](README.de.md)
* 🇫🇷 **Français:** [README.fr.md](README.fr.md)

To add a language, copy `src/i18n/locales/en.js`, translate all values, register the file in `src/renderer/index.html`, `src/i18n/main.js`, and `LANGUAGES` in `src/renderer/app.js`, then run `npm test` (validates identical keys and `{params}` across all locales).

---

## 🚀 Installation & Downloads (`v1.4.5`)

Download the latest unified release from [GitHub Releases (`v1.4.5`)](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/tag/v1.4.5):

* **Windows Installer (NSIS):** [`FNIRSI.2C23T.Studio.Setup.1.4.5.exe`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/FNIRSI.2C23T.Studio.Setup.1.4.5.exe) (Desktop Icon & Start Menu integration)
* **Windows Portable:** [`FNIRSI-2C23T-Studio-Portable-1.4.5.exe`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/FNIRSI-2C23T-Studio-Portable-1.4.5.exe) (Single self-contained `.exe`)
* **Android Tablet App (`.apk`):** [`FNIRSI-2C23T-Studio-Android-1.4.5.apk`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/FNIRSI-2C23T-Studio-Android-1.4.5.apk) (10-inch USB-OTG Companion)
* **NeoScope Firmware (`HW4.0`, `0x08007000`):** [`F2C23T-v1.4.5-HW4.0-08007000.bin`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/F2C23T-v1.4.5-HW4.0-08007000.bin)
* **NeoScope Firmware (`<HW4.0`, `0x08008000`):** [`F2C23T-v1.4.5-08008000.bin`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/F2C23T-v1.4.5-08008000.bin)
* **User Manuals (PDF):** [`FNIRSI-2C23T_User_Manual.pdf`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/FNIRSI-2C23T_User_Manual.pdf) · [`FNIRSI-2C23T_Bedienungsanleitung.pdf`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/FNIRSI-2C23T_Bedienungsanleitung.pdf)
* **Firmware Checksums:** [`SHA256SUMS.txt`](https://github.com/Daddelgreis74/fnirsi-2c23t-studio/releases/download/v1.4.5/SHA256SUMS.txt)

> You can also download and flash **NeoScope** or **OpenScope** firmware directly inside **FNIRSI 2C23T Studio** using the **⚡ 2C23T Firmware** modal.

---

## 🛠️ Development & Building

```bash
# Clone the repository
git clone https://github.com/Daddelgreis74/fnirsi-2c23t-studio.git
cd fnirsi-2c23t-studio

# Install Studio dependencies
npm install

# Run Studio unit tests (117 tests)
npm test

# Start development preview
npm start

# Build Windows Installer and Portable executable
npm run dist

# Build & test NeoScope firmware (Linux / macOS / WSL with clang, rust-lld, python3)
make -C firmware test
make -C firmware release
```

---

## 🤝 Credits & Contributors

Special thanks to **[@Renouveaux](https://github.com/Renouveaux)** for his outstanding contributions that turned *FNIRSI 2C23T Studio* from a telemetry viewer into a complete measurement and analysis lab:
* **Precision Calibration:** Corrected 12-division horizontal scaling, vertical firmware formula (`754 / 20000`), and crisp waveform rendering without `shadowBlur`.
* **Oscilloscope Tooling:** `UART`, `I2C`, and `SPI` bus decoders, measurement cursors, capture history with reference overlay & CSV export, `XY` mode, and `CH1 ± CH2` math traces.
* **Localization & Quality:** Full i18n architecture (German, French, English) with automated unit tests (`117` tests total), Light theme, keyboard shortcuts, and acoustic DMM threshold alarm.

Special thanks as well to **[@rosenrot00](https://github.com/rosenrot00)** for creating the open-source **[OpenScope-2C23T](https://github.com/rosenrot00/OpenScope-2C23T)** firmware that **NeoScope-2C23T** builds upon.

---

## 📜 License

* **FNIRSI 2C23T Studio (`src/`, `assets/`):** [MIT License](LICENSE) — Developed by **Daddelgreis74** (2026).
* **NeoScope-2C23T Firmware (`firmware/`):** [GNU General Public License v3.0](firmware/LICENSE.md) — Forked from `rosenrot00/OpenScope-2C23T`.
