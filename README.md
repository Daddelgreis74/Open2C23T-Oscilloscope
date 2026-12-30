# Open2C23T-Oscilloscope ⚡🔬

> **Unified Windows and Linux Desktop Studio, Android Tablet Companion & Open2C23T Custom Firmware Monorepo for the FNIRSI 2C23T Handheld 3-in-1 Digital Oscilloscope, Multimeter & DDS Function Generator.**

[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20Android-00f2fe.svg)](#)
[![License: MIT / GPLv3](https://img.shields.io/badge/License-MIT%20%2F%20GPLv3%20(firmware)-blue.svg)](LICENSE)
[![Release](https://img.shields.io/badge/Release-v1.9.10-10b981.svg)](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/tag/v1.9.10)

🇬🇧 **English** · 🇩🇪 [Deutsch](README.de.md) · 🇫🇷 [Français](README.fr.md)

---

## 📸 Screenshots & Preview

| Digital Multimeter & Live Mini-2C23T | Dual-Channel Oscilloscope & Live Mini-2C23T |
|:---:|:---:|
| ![Digital Multimeter & Data Logger](assets/screenshots/dmm_studio.jpg) | ![Dual-Channel Oscilloscope & Live Lab](assets/screenshots/scope_studio.jpg) |

| Arbitrary DDS Waveform Studio | Print Lab Report (A4/PDF & ESC/POS) |
|:---:|:---:|
| ![Arbitrary DDS Waveform Designer](assets/screenshots/dds_generator.jpg) | ![Print Lab Report & ESC/POS Preview](assets/screenshots/print_studio.jpg) |

---

## 📖 User Manuals (PDF)

| English (`Open2C23T-Oscilloscope_User_Manual.pdf`) | Deutsch (`Open2C23T-Oscilloscope_Bedienungsanleitung.pdf`) |
| :---: | :---: |
| <a href="docs/Open2C23T-Oscilloscope_User_Manual.pdf"><img src="docs/images/manual_preview_en.png" width="200" alt="Open2C23T-Oscilloscope User Manual (English PDF)"></a> | <a href="docs/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf"><img src="docs/images/manual_preview_de.png" width="200" alt="Open2C23T-Oscilloscope Bedienungsanleitung (German PDF)"></a> |
| [Download / View English PDF](docs/Open2C23T-Oscilloscope_User_Manual.pdf) | [Download / View German PDF](docs/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf) |

---

## 🌟 Features

* **⚡ 10,000-Count Digital Multimeter & Data Logger (DMM Studio):**
  * Large OLED-style digital display with 12 switchable ranges (`DC V`, `AC V True-RMS`, `DC mV`, `DC A`, `AC A`, `mA/µA`, Resistance `Ω`, Capacitance `F`, Continuity 🔔, Diode `▶|`, Frequency `Hz`, Temperature `°C`), `AUTO` DC/AC voltage detection, and natural low-current decimals (`59 µA` without artificial `.0000` padding).
  * Bidirectional **`HOLD` (`▶‖`)** & **`REL Δ` (`SAVE`)** hardware sync over USB-CDC (`$DMMSTATE`), instant on-device **`CH1`** `MIN`/`AVG`/`MAX` reset, dynamic analog bargraph, and acoustic **Target/Tolerance alarm** (e.g. `3.3 V ± 0.1 V`).
  * Audible PC continuity buzzer, continuous real-time trend plot with auto-scaling, Min/Max/Avg statistics, 1-click CSV export, and automatic 5 MB telemetry log rotation (`dmm_telemetry.log` → `.old`).
* **🔬 Dual-Channel 60 FPS Oscilloscope Lab:**
  * Live hardware telemetry over USB-CDC (`CH1` yellow, `CH2` cyan/blue) with hardware ground markers and precision calibration (`12 div` horizontal, `754 / 20000` vertical factor).
  * Time/Div (`500 µs` – `10 ms`) and Volts/Div controls, `XY` mode, `CH1 ± CH2` math trace, plus on-device **1 px traces**, **zoom in held / `SINGLE` captures (`◀▶`)**, **direct `▲▼` V/div**, **`FREE` trigger**, **`AUTO` long-press baseline zero calibration**, and **`CH1` long-press Analytical/Math menu** (`FFT`, **Bode plot**).
  * Live FFT spectrum analyzer, phosphor persistence glow, synchronized measurements ($V_{pp}$, $V_{rms}$, frequency), protocol bus decoders (`UART`, `I2C`, `SPI`), dual measurement cursors, and capture history with reference overlay & CSV export.
* **⚡ Arbitrary Waveform Studio (ARBT Designer):**
  * Interactive waveform editor (freehand drawing or Sine, Square, Triangle, Sawtooth, ECG pulse, Noise presets) with 1-click `.CSV` export straight to the 2C23T USB storage, plus on-device **7-digit whole-Hz editor (`1 Hz`–`2,000,000 Hz`)**, saved amplitude, and **`CH1` long-press Sweep & FM modulation**.
* **📱 Android Tablet Companion App (10" USB-OTG, Kotlin / Jetpack Compose):**
  * Full-screen 10-inch mobile workstation over USB-OTG: DMM (`AUTO DC` / `AUTO AC`, `RANGE: AUTO/MAN`, bidirectional `HOLD` & `REL Δ` sync), dual-channel oscilloscope with zoom & pan, signal generator, and built-in GitHub in-app `.apk` updater.
* **📸 Live Screenshot & Capture Archive:**
  * Automatic detection of `.BMP` screenshots captured with the device's `SAVE` key, detail view, zoom, and 1-click PNG export.
* **🚀 Integrated Firmware Flasher, Bootloader Backup & Recovery:**
  * 1-click channel selector switching between **Open2C23T** (`Daddelgreis74/Open2C23T-Oscilloscope`) and upstream **OpenScope** (`rosenrot00/OpenScope-2C23T`).
  * Automatic hardware revision matching (`HW4.0` vs `<HW4.0`) with Cortex-M vector-table validation, throttled `O_SYNC` bootloader (`MENU + Power`) flashing, read-only bootloader backup (`boot_old.bin`/`boot_hw4.bin` + CRC32), and USB-MSC Windows drive refresh fix.
* **🔌 Cross-platform USB Detection & Desktop Polish:**
  * Native USB serial detection on Windows and Linux (`VID_2E3C` / `PID_5720`), manual port selection, Light & Dark themes, and keyboard shortcuts.

---

## 📜 Unified Monorepo Architecture (App + Open2C23T Firmware)

This repository unifies both components in a single monorepo with a synchronized CI/CD pipeline ([.github/workflows/build-and-release.yml](.github/workflows/build-and-release.yml)):

| Directory | Component | License | Key Highlights & Build Output |
|---|---|---|---|
| `src/`, `assets/` | **Open2C23T-Oscilloscope** (Electron Desktop Suite) | MIT ([LICENSE](LICENSE)) | Live DMM/Scope/DDS lab, Target Alarm, Firmware Flasher (`Open2C23T`/`OpenScope`), Windows installers, Linux AppImage and Debian package |
| `android-app/` | **Open2C23T-Oscilloscope Android** (Kotlin / Jetpack Compose) | MIT ([LICENSE](LICENSE)) | 10" USB-OTG workstation (DMM `AUTO DC/AC`, `HOLD`/`REL Δ` sync, Scope zoom/pan, Gen) & signed `.apk` in-app updater |
| `firmware/` | **Open2C23T** (GPLv3 fork of `OpenScope-2C23T`) | GPLv3 ([firmware/LICENSE.md](firmware/LICENSE.md)) | Based on **OpenScope `v2026.12.9`**: **Procedural Open2C23T boot splash** (~1.05 KiB Flash / `0 B` RAM), **held/SINGLE Y-T zoom**, **direct `▲▼` V/div**, **1 px traces**, **7-digit Hz editor**, **fail-safe settings writes**, **`CH1` DMM stats reset**, natural low-current decimals, bidirectional `HOLD`/`REL Δ` sync, `AUTO` DC/AC display, faster **HW4.0 `PC9` continuity beep**, and USB-MSC Windows refresh fix; `HW4.0` & `<HW4.0` `.bin` + `SHA256SUMS.txt` |

Every push or release tag (`v*`) automatically runs all Studio unit tests (`npm test`, `157` tests), all firmware sanitizer & layout tests (`make -C firmware test`), and bundles desktop packages, the Android APK, and firmware binaries into one unified GitHub Release.

---

## 🌍 Languages

The Studio interface is available in **English, Deutsch, Français, Українська, and Русский** via the top-bar language selector (saved across restarts; defaults to your OS locale or English).

* 🇬🇧 **English:** [README.md](README.md) (this file)
* 🇩🇪 **Deutsch:** [README.de.md](README.de.md)
* 🇫🇷 **Français:** [README.fr.md](README.fr.md)

To add a language, copy `src/i18n/locales/en.js`, translate all values, register the file in `src/renderer/index.html`, `src/i18n/main.js`, and `LANGUAGES` in `src/renderer/app.js`, then run `npm test` (validates identical keys and `{params}` across all locales).

---

## 🚀 Installation & Downloads (`v1.9.10`)

Download the latest unified release from [GitHub Releases (`v1.9.10`)](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/tag/v1.9.10):

* **Windows Installer (NSIS):** [`Open2C23T-Oscilloscope.Setup.1.9.10.exe`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope.Setup.1.9.10.exe) (Desktop Icon & Start Menu integration)
* **Windows Portable:** [`Open2C23T-Oscilloscope-Portable-1.9.10.exe`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-Portable-1.9.10.exe) (Single self-contained `.exe`)
* **Linux AppImage & Debian (`.deb`):** [`Open2C23T-Oscilloscope-1.9.10.AppImage`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10.AppImage) · [`Open2C23T-Oscilloscope-1.9.10.deb`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10.deb)
* **macOS Apple Silicon (experimental):** [`Open2C23T-Oscilloscope-1.9.10-mac-arm64.dmg`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10-mac-arm64.dmg) · [`Open2C23T-Oscilloscope-1.9.10-mac-arm64.zip`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10-mac-arm64.zip)
* **Android Tablet App (`.apk`):** [`Open2C23T-Oscilloscope-Android-1.9.10.apk`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-Android-1.9.10.apk) (10-inch USB-OTG Companion)
* **Open2C23T Firmware (`HW4.0`, `0x08007000`):** [`F2C23T-v1.9.10-HW4.0-08007000.bin`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/F2C23T-v1.9.10-HW4.0-08007000.bin)
* **Open2C23T Firmware (`<HW4.0`, `0x08008000`):** [`F2C23T-v1.9.10-08008000.bin`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/F2C23T-v1.9.10-08008000.bin)
* **User Manuals (PDF):** [`Open2C23T-Oscilloscope_User_Manual.pdf`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope_User_Manual.pdf) · [`Open2C23T-Oscilloscope_Bedienungsanleitung.pdf`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf)
* **Firmware Checksums:** [`SHA256SUMS.txt`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/SHA256SUMS.txt)

> You can also download and flash **Open2C23T** or **OpenScope** firmware directly inside **Open2C23T-Oscilloscope** using the **⚡ 2C23T Firmware** modal.

### macOS (Apple Silicon, experimental)

Experimental native macOS ARM64 support is included in this repository (thanks to `@apetrinc`).

Verified functionality:
- FNIRSI 2C23T USB device detection using Swift and IOKit.
- Automatic connection and disconnection detection.
- USB mass-storage access with stock firmware.
- Screenshot browsing and viewing.
- Asynchronous device discovery.

Current limitations:
- Firmware flashing is disabled on macOS.
- Waveform CSV writing to the device is disabled.
- USB CDC live communication has not yet been hardware-validated.
- macOS builds are currently unsigned development builds.

For installation, building, testing and technical details,
see [macOS build and support documentation](docs/macOS.md).

### Linux

The desktop app detects `/dev/tty*` ports with USB vendor ID `2e3c` and product ID `5720`.
It detects the mounted USB storage volume with `lsblk`.

Run the app from the repository:

```bash
npm install
npm start
```

The desktop session or the `dialout` group must have read and write access to the USB serial device.
Connect the oscilloscope before you start the app.

---

## 🛠️ Development & Building

```bash
# Clone the repository
git clone https://github.com/Daddelgreis74/Open2C23T-Oscilloscope.git
cd Open2C23T-Oscilloscope

# Install Studio dependencies
npm install

# Run Studio unit tests
npm test

# Start development preview
npm start

# Build Windows Installer and Portable executable
npm run dist

# Build Linux AppImage and Debian package
npm run dist:linux

# Build macOS Apple Silicon application (requires Xcode/Swift)
npm run dist:mac

# Build & test NeoScope firmware (Linux / macOS / WSL with clang, rust-lld, python3)
make -C firmware test
make -C firmware release
```

---

## 🤝 Credits & Contributors

Special thanks to **[@Renouveaux](https://github.com/Renouveaux)** for his outstanding contributions that turned *FNIRSI 2C23T Studio* from a telemetry viewer into a complete measurement and analysis lab:
* **Precision Calibration:** Corrected 12-division horizontal scaling, vertical firmware formula (`754 / 20000`), and crisp waveform rendering without `shadowBlur`.
* **Oscilloscope Tooling:** `UART`, `I2C`, and `SPI` bus decoders, measurement cursors, capture history with reference overlay & CSV export, `XY` mode, and `CH1 ± CH2` math traces.
* **Localization & Quality:** Full i18n architecture (German, French, English) with automated unit tests (`122` tests total), Light theme, keyboard shortcuts, and acoustic DMM threshold alarm.

Special thanks as well to **[@rosenrot00](https://github.com/rosenrot00)** for creating the open-source **[OpenScope-2C23T](https://github.com/rosenrot00/OpenScope-2C23T)** firmware that **NeoScope-2C23T** builds upon.

---

## 📜 License

* **Open2C23T Studio (`src/`, `assets/`):** [MIT License](LICENSE) — Developed by **Daddelgreis74** (2026).
* **NeoScope-2C23T Firmware (`firmware/`):** [GNU General Public License v3.0](firmware/LICENSE.md) — Forked from `rosenrot00/OpenScope-2C23T`.
