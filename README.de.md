# Open2C23T-Oscilloscope ⚡🔬

> **Vereintes Windows- und Linux-Desktop-Studio, Android-Tablet-Companion & Open2C23T-Firmware-Monorepo für das tragbare 3-in-1 Digital-Oszilloskop, Multimeter & den DDS-Funktionsgenerator FNIRSI 2C23T.**

[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20Android-00f2fe.svg)](#)
[![License: MIT / GPLv3](https://img.shields.io/badge/Lizenz-MIT%20%2F%20GPLv3%20(Firmware)-blue.svg)](LICENSE)
[![Release](https://img.shields.io/badge/Release-v1.9.10-10b981.svg)](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/tag/v1.9.10)

🇬🇧 [English](README.md) · 🇩🇪 **Deutsch** · 🇫🇷 [Français](README.fr.md)

---

## 📸 Screenshots & Vorschau

| Digital-Multimeter & Live Mini-2C23T | Dual-Channel Oszilloskop & Live Mini-2C23T |
|:---:|:---:|
| ![Digital-Multimeter & Datenlogger](assets/screenshots/dmm_studio.jpg) | ![Dual-Channel Oszilloskop](assets/screenshots/scope_studio.jpg) |

| Arbitrary DDS Waveform Studio | Laborbericht drucken (A4/PDF & ESC/POS) |
|:---:|:---:|
| ![Arbitrary Waveform Designer](assets/screenshots/dds_generator.jpg) | ![Laborbericht drucken & ESC/POS-Vorschau](assets/screenshots/print_studio.jpg) |

---

## 📖 Bedienungsanleitungen (PDF)

| Deutsch (`Open2C23T-Oscilloscope_Bedienungsanleitung.pdf`) | English (`Open2C23T-Oscilloscope_User_Manual.pdf`) |
| :---: | :---: |
| <a href="docs/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf"><img src="docs/images/manual_preview_de.png" width="200" alt="Open2C23T-Oscilloscope Bedienungsanleitung (Deutsches PDF)"></a> | <a href="docs/Open2C23T-Oscilloscope_User_Manual.pdf"><img src="docs/images/manual_preview_en.png" width="200" alt="Open2C23T-Oscilloscope User Manual (Englisches PDF)"></a> |
| [Deutsches PDF herunterladen / ansehen](docs/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf) | [Englisches PDF herunterladen / ansehen](docs/Open2C23T-Oscilloscope_User_Manual.pdf) |

---

## 🌟 Funktionen

* **⚡ 10.000 Counts Digital-Multimeter & Datenlogger (DMM Studio):**
  * Großes Digitaldisplay im OLED-Stil mit 12 umschaltbaren Messbereichen (`DC V`, `AC V True-RMS`, `DC mV`, `DC A`, `AC A`, `mA/µA`, Widerstand `Ω`, Kapazität `F`, Durchgang 🔔, Diodentest `▶|`, Frequenz `Hz`, Temperatur `°C`), `AUTO` DC/AC-Spannungserkennung und echter Auflösung im Niedrigstrom-Modus (`59 µA` ohne künstliche `.0000`-Nullen).
  * Bidirektionaler **`HOLD` (`▶‖`)** & **`REL Δ` (`SAVE`)** Hardware-Sync über USB-CDC (`$DMMSTATE`), sofortiger **`CH1`**-Reset für `MIN`/`AVG`/`MAX` direkt am Gerät, dynamischer Analog-Bargraph und akustischer **Zielwert-/Toleranz-Alarm** (z. B. `3.3 V ± 0.1 V`).
  * Akustischer PC-Durchgangsprüfer, kontinuierlicher Echtzeit-Kurvenschreiber mit Auto-Skalierung, Min/Max/Avg, 1-Klick CSV-Export und automatische 5-MB-Logrotation (`dmm_telemetry.log` → `.old`).
* **🔬 Dual-Channel 60 FPS Oszilloskop-Labor:**
  * Reale Hardware-Live-Telemetrie über USB-CDC (`CH1` Gelb, `CH2` Cyan/Blau) mit Hardware-Ground-Markern und Präzisions-Kalibrierung (`12 Div` horizontal, `754 / 20000` Vertikalfaktor).
  * Time/Div (`500 µs` – `10 ms`), Volts/Div, `XY`-Modus, `CH1 ± CH2` Mathe-Spur sowie direkt am Gerät **1-px-Traces**, **Zoom in pausierten / `SINGLE`-Aufnahmen (`◀▶`)**, **direktes `▲▼` für `V/div`**, **`FREE`-Trigger**, **`AUTO` (lang) Baseline-Nullabgleich** und **`CH1` (lang) Analytical/Math-Menü** (`FFT`, **Bode-Plot**).
  * Live FFT-Spektrumanalysator, Phosphor-Nachleuchteffekt, synchronisierte Messwerte ($V_{pp}$, $V_{rms}$, Frequenz), Protokoll-Bus-Decoder (`UART`, `I2C`, `SPI`), Mess-Cursor und Capture-Historie mit Referenz-Overlay & CSV-Export.
* **⚡ Arbitrary Waveform Studio (ARBT Designer):**
  * Interaktiver Kurveneditor (Freihand-Zeichnen oder Vorlagen: Sinus, Rechteck, Dreieck, Sägezahn, EKG-Puls, Rauschen) mit 1-Klick-`.CSV`-Export direkt auf den 2C23T-Speicher sowie **7-stelliger Hz-Editor (`1 Hz`–`2,000,000 Hz`)**, gespeicherte Amplitude und **`CH1` (lang) Sweep & FM-Modulation** am Gerät.
* **📱 Android Tablet Companion App (10" USB-OTG, Kotlin / Jetpack Compose):**
  * Vollbild-Workstation für 10-Zoll-Tablets per USB-OTG: DMM (`AUTO DC` / `AUTO AC`, `RANGE: AUTO/MAN`, bidirektionaler `HOLD` & `REL Δ` Sync), Dual-Kanal-Oszilloskop mit Zoom & Verschiebung, Signalgenerator und integriertem GitHub In-App-`.apk`-Updater.
* **📸 Live Screenshot- & Aufnahmen-Archiv:**
  * Automatische Erkennung aller mit der `SAVE`-Taste des 2C23T aufgenommenen Screenshots (`.BMP`), Detailansicht, Zoom und 1-Klick-PNG-Export.
* **🚀 Integrierter Firmware-Flasher, Bootloader-Backup & Recovery:**
  * 1-Klick-Kanalwähler direkt zwischen **Open2C23T** (`Daddelgreis74/Open2C23T-Oscilloscope`) und Upstream **OpenScope** (`rosenrot00/OpenScope-2C23T`).
  * Automatische Hardware-Erkennung (`HW4.0` vs. `<HW4.0`) inkl. Cortex-M-Vektortabellen-Prüfung, gedrosseltem `O_SYNC` Bootloader-Transfer (`MENU + Power`), schreibgeschütztem Bootloader-Backup (`boot_old.bin`/`boot_hw4.bin` + CRC32) und USB-MSC Windows-Laufwerks-Refresh-Fix.
* **🔌 Plattformübergreifende USB-Erkennung:**
  * Native USB-Seriellerkennung unter Windows und Linux (`VID_2E3C` / `PID_5720`), manuelle Portauswahl, Light/Dark-Theme und Tastatur-Shortcuts.

---

## 📜 Einheitliche Monorepo-Architektur (App + Open2C23T-Firmware)

Dieses Repository vereint beide Komponenten in einem gemeinsamen Monorepo mit gekoppelter CI/CD-Pipeline ([.github/workflows/build-and-release.yml](.github/workflows/build-and-release.yml)):

| Verzeichnis | Komponente | Lizenz | Schwerpunkte & Build-Ergebnis |
|---|---|---|---|
| `src/`, `assets/` | **Open2C23T-Oscilloscope** (Electron Desktop Suite) | MIT ([LICENSE](LICENSE)) | Live-Labor für DMM/Scope/DDS, Zielwert-Alarm, Firmware-Flasher, Windows-Installer, Linux-AppImage und Debian-Paket |
| `android-app/` | **Open2C23T-Oscilloscope Android** (Kotlin / Jetpack Compose) | MIT ([LICENSE](LICENSE)) | 10-Zoll-USB-OTG-Workstation (DMM `AUTO DC/AC`, `HOLD`/`REL Δ` Sync, Scope Zoom/Pan, Gen) & signierte `.apk` mit In-App-Updater |
| `firmware/` | **Open2C23T** (GPLv3-Fork von `OpenScope-2C23T`) | GPLv3 ([firmware/LICENSE.md](firmware/LICENSE.md)) | Basiert auf **OpenScope `v2026.12.9`**: **Prozedurales Open2C23T-Bootlogo** (~1,05 KiB Flash / `0 B` RAM), **Zoom in HOLD/SINGLE**, **direktes `▲▼` V/div**, **1-px-Traces**, **7-stelliger Hz-Editor**, **ausfallsicheres Settings-Speichern**, **`CH1` DMM-Statistik-Reset**, echte Niedrigstrom-Nachkommastellen, bidirektionaler `HOLD`/`REL Δ` Sync, `AUTO` DC/AC-Anzeige, schnellerer **HW4.0-`PC9`-Durchgangspiepser**, USB-MSC Windows-Refresh-Fix; `HW4.0` & `<HW4.0` `.bin` + `SHA256SUMS.txt` |

Bei jedem Push oder Release-Tag (`v*`) laufen automatisch alle Studio-Unit-Tests (`npm test`, `122` Tests), alle Firmware-Sanitizer- & Layout-Tests (`make -C firmware test`) sowie Desktop-Pakete, Android-APK und Firmware-Binaries zusammen in einem gemeinsamen GitHub-Release.

---

## 🌍 Sprachen

Die Studio-Oberfläche ist auf **Deutsch, Français und English** verfügbar (umschaltbar oben in der Leiste, Einstellung wird gespeichert; beim ersten Start gilt die Systemsprache, sonst Englisch).

* 🇬🇧 **English:** [README.md](README.md)
* 🇩🇪 **Deutsch:** [README.de.md](README.de.md) (diese Datei)
* 🇫🇷 **Français:** [README.fr.md](README.fr.md)

Neue Sprachen lassen sich ergänzen, indem `src/i18n/locales/en.js` kopiert, übersetzt und in `src/renderer/index.html`, `src/i18n/main.js` sowie `LANGUAGES` in `src/renderer/app.js` eingetragen wird (`npm test` prüft alle Schlüssel und `{params}` automatisch).

---

## 🚀 Installation & Downloads (`v1.9.10`)

Aktuelle Releases stehen direkt unter [GitHub Releases (`v1.9.10`)](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/tag/v1.9.10) bereit:

* **Windows-Installer (NSIS):** [`Open2C23T-Oscilloscope.Setup.1.9.10.exe`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope.Setup.1.9.10.exe) (Desktop-Symbol & Startmenü-Eintrag)
* **Windows Portable:** [`Open2C23T-Oscilloscope-Portable-1.9.10.exe`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-Portable-1.9.10.exe) (einzelne eigenständige `.exe`)
* **Linux AppImage & Debian (`.deb`):** [`Open2C23T-Oscilloscope-1.9.10.AppImage`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10.AppImage) · [`Open2C23T-Oscilloscope-1.9.10.deb`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10.deb)
* **macOS Apple Silicon (experimentell):** [`Open2C23T-Oscilloscope-1.9.10-mac-arm64.dmg`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10-mac-arm64.dmg) · [`Open2C23T-Oscilloscope-1.9.10-mac-arm64.zip`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-1.9.10-mac-arm64.zip)
* **Android Tablet App (`.apk`):** [`Open2C23T-Oscilloscope-Android-1.9.10.apk`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope-Android-1.9.10.apk) (10-Zoll-USB-OTG-Companion)
* **Open2C23T-Firmware (`HW4.0`, `0x08007000`):** [`F2C23T-v1.9.10-HW4.0-08007000.bin`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/F2C23T-v1.9.10-HW4.0-08007000.bin)
* **Open2C23T-Firmware (`<HW4.0`, `0x08008000`):** [`F2C23T-v1.9.10-08008000.bin`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/F2C23T-v1.9.10-08008000.bin)
* **Bedienungsanleitungen (PDF):** [`Open2C23T-Oscilloscope_Bedienungsanleitung.pdf`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf) · [`Open2C23T-Oscilloscope_User_Manual.pdf`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/Open2C23T-Oscilloscope_User_Manual.pdf)
* **Prüfsummen:** [`SHA256SUMS.txt`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.10/SHA256SUMS.txt)

> Alternativ kannst du **Open2C23T** oder **OpenScope** auch direkt in **Open2C23T-Oscilloscope** über den Button **⚡ 2C23T Firmware** mit 1 Klick herunterladen und flashen.

---

## 🛠️ Entwicklung & eigener Build

```bash
# Repository klonen
git clone https://github.com/Daddelgreis74/Open2C23T-Oscilloscope.git
cd Open2C23T-Oscilloscope

# Studio-Abhängigkeiten installieren
npm install

# Studio-Unit-Tests ausführen (122 Tests)
npm test

# App im Entwicklungsmodus starten
npm start

# Windows-Installer & Portable-Version bauen
npm run dist

# Linux-AppImage und Debian-Paket bauen
npm run dist:linux

# NeoScope-Firmware testen & bauen (Linux / macOS / WSL mit clang, rust-lld, python3)
make -C firmware test
make -C firmware release
```

---

## 🤝 Danksagung & Mitwirkende

Ein ganz besonderer Dank gilt **[@Renouveaux](https://github.com/Renouveaux)** für seine herausragenden Beiträge, mit denen *FNIRSI 2C23T Studio* von einem Telemetrie-Viewer zu einem vollwertigen Mess- und Analyse-Labor gewachsen ist:
* **Präzisions-Kalibrierung:** Korrektur der horizontalen 12-Division-Skalierung, der vertikalen Firmware-Formel (`754 / 20000`) sowie der scharfen Signal-Darstellung ohne `shadowBlur`.
* **Oszilloskop-Tooling:** `UART`-, `I2C`- und `SPI`-Bus-Decoder, Mess-Cursor, Capture-Historie mit Referenz-Overlay & CSV-Export sowie `XY`- und `CH1 ± CH2` Mathe-Modi.
* **Mehrsprachigkeit & Qualität:** Vollständige i18n-Architektur (Deutsch, Französisch, Englisch) inklusive automatisierter Unit-Tests (aktuell `122` Tests), Light-Theme, Tastatur-Shortcuts und akustischem DMM-Grenzwert-Alarm.

Vielen Dank ebenfalls an **[@rosenrot00](https://github.com/rosenrot00)** für die Entwicklung der Open-Source-Firmware **[OpenScope-2C23T](https://github.com/rosenrot00/OpenScope-2C23T)**, auf der **NeoScope-2C23T** aufbaut.

---

## 📜 Lizenz

* **Open2C23T Studio (`src/`, `assets/`):** [MIT-Lizenz](LICENSE) — entwickelt von **Daddelgreis74** (2026).
* **NeoScope-2C23T Firmware (`firmware/`):** [GNU General Public License v3.0](firmware/LICENSE.md) — Fork von `rosenrot00/OpenScope-2C23T`.
