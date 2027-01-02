# Open2C23T-Oscilloscope ⚡🔬

> **Studio de bureau Windows et Linux unifié, application Android compagnon et monorepo du firmware Open2C23T pour l'oscilloscope, multimètre et générateur de fonctions DDS portable 3-en-1 FNIRSI 2C23T.**

[![Platform](https://img.shields.io/badge/Plateforme-Windows%20%7C%20Linux%20%7C%20Android-00f2fe.svg)](#)
[![License: MIT / GPLv3](https://img.shields.io/badge/Licence-MIT%20%2F%20GPLv3%20(firmware)-blue.svg)](LICENSE)
[![Release](https://img.shields.io/badge/Version-v1.9.12-10b981.svg)](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/tag/v1.9.12)

🇬🇧 [English](README.md) · 🇩🇪 [Deutsch](README.de.md) · 🇫🇷 **Français**

---

## 📸 Captures d'écran & Aperçu

| Multimètre numérique & Mini-2C23T | Oscilloscope double voie & Mini-2C23T |
|:---:|:---:|
| ![Multimètre numérique](assets/screenshots/dmm_studio.jpg) | ![Oscilloscope double voie](assets/screenshots/scope_studio.jpg) |

| Arbitrary DDS Waveform Studio | Imprimer le rapport (A4/PDF & ESC/POS) |
|:---:|:---:|
| ![Arbitrary Waveform Studio](assets/screenshots/dds_generator.jpg) | ![Imprimer le rapport & ESC/POS](assets/screenshots/print_studio.jpg) |

---

## 📖 Manuels d'utilisation (PDF)

| English (`Open2C23T-Oscilloscope_User_Manual.pdf`) | Deutsch (`Open2C23T-Oscilloscope_Bedienungsanleitung.pdf`) |
| :---: | :---: |
| <a href="docs/Open2C23T-Oscilloscope_User_Manual.pdf"><img src="docs/images/manual_preview_en.png" width="200" alt="Open2C23T-Oscilloscope User Manual (English PDF)"></a> | <a href="docs/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf"><img src="docs/images/manual_preview_de.png" width="200" alt="Open2C23T-Oscilloscope Bedienungsanleitung (German PDF)"></a> |
| [Télécharger / Voir le PDF (EN)](docs/Open2C23T-Oscilloscope_User_Manual.pdf) | [Télécharger / Voir le PDF (DE)](docs/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf) |

---

## 🌟 Fonctionnalités

* **⚡ Multimètre numérique 10 000 points et enregistreur de données (DMM Studio) :**
  * Grand afficheur de style OLED avec 12 plages commutables (`DC V`, `AC V True-RMS`, `DC mV`, `DC A`, `AC A`, `mA/µA`, résistance `Ω`, capacité `F`, continuité 🔔, test de diode `▶|`, fréquence `Hz`, température `°C`), détection `AUTO` DC/AC et résolution réelle en faible courant (`59 µA` sans zéros artificiels).
  * Synchronisation matérielle bidirectionnelle **`HOLD` (`▶‖`)** & **`REL Δ` (`SAVE`)** via USB-CDC (`$DMMSTATE`), réinitialisation instantanée **`CH1`** des stats `MIN`/`AVG`/`MAX`, barre analogique dynamique et **alarme cible/tolérance** (ex. `3.3 V ± 0.1 V`).
  * Testeur de continuité sonore PC, tracé de tendance temps réel, Min/Max/Moy, export CSV en un clic et rotation automatique des journaux à 5 Mo (`dmm_telemetry.log` → `.old`).
* **🔬 Laboratoire oscilloscope double voie 60 FPS :**
  * Télémétrie matérielle réelle via USB-CDC (`CH1` jaune, `CH2` cyan/bleu) avec calibration de précision (`12 div`, facteur vertical `754 / 20000`), mode `XY`, trace mathématique `CH1 ± CH2`, ainsi que **`FREE` trigger**, **calibration zéro (`AUTO` long)** et **menu Analytical/Math (`CH1` long : FFT, diagramme de Bode)**.
  * Analyseur de spectre FFT en direct, rémanence de phosphore, mesures synchronisées ($V_{pp}$, $V_{rms}$, fréquence), décodeurs de bus (`UART`, `I2C`, `SPI`), curseurs et historique des captures avec export CSV.
* **⚡ Arbitrary Waveform Studio (concepteur ARBT) :**
  * Éditeur de courbes interactif avec export `.CSV` en un clic sur le 2C23T, plus **Sweep & modulation FM (`CH1` long)** sur l'appareil.
* **📱 Application Android Tablette (10" USB-OTG, Kotlin / Jetpack Compose) :**
  * Station plein écran 10 pouces via USB-OTG : multimètre (`AUTO DC` / `AUTO AC`, `RANGE: AUTO/MAN`, sync `HOLD` & `REL Δ`), oscilloscope double voie avec zoom/déplacement, générateur de signaux et mise à jour intégrée depuis GitHub.
* **📸 Archive de captures d'écran & Flasher Firmware :**
  * Détection automatique des captures `.BMP` (`SAVE`), vue détaillée, zoom et export PNG en un clic.
  * Sélecteur de canal **Open2C23T** (`Daddelgreis74/Open2C23T-Oscilloscope`) / **OpenScope** (`rosenrot00/OpenScope-2C23T`), vérification automatique `HW4.0` vs `<HW4.0` (table de vecteurs Cortex-M), sauvegarde du bootloader en lecture seule (`boot_*.bin` + CRC32), transfert `O_SYNC` sécurisé (`MENU + Power`) et correctif de rafraîchissement USB-MSC sous Windows.
* **🔌 Détection USB multiplateforme :**
  * Détection série USB native sous Windows et Linux (`VID_2E3C` / `PID_5720`), sélection manuelle du port, thèmes clair/sombre et raccourcis clavier.

---

## 📜 Architecture Monorepo unifiée (App + Firmware Open2C23T)

Ce dépôt regroupe les applications Windows et Linux, l'application Android et le firmware **Open2C23T** (`firmware/`, GPLv3, fork d'`OpenScope-2C23T`) dans un workflow CI/CD commun ([.github/workflows/build-and-release.yml](.github/workflows/build-and-release.yml)) :

* **`src/`, `assets/` (MIT) :** application Electron multiplateforme (*Open2C23T-Oscilloscope*), installateurs Windows, AppImage Linux et paquet Debian.
* **`android-app/` (MIT) :** application tablette Android 10" USB-OTG (Kotlin / Jetpack Compose) avec mise à jour intégrée (`.apk` signée).
* **`firmware/` (GPLv3) :** firmware **Open2C23T** basé sur **OpenScope `v2026.12.9`** avec **écran de démarrage Open2C23T**, **zoom en capture `HOLD`/`SINGLE`**, **V/div direct via `▲▼`**, **tracés 1 px**, **éditeur 7 chiffres en Hz**, **sauvegarde tolérante aux pannes**, **reset `MIN`/`AVG`/`MAX` via `CH1`**, **décimales réelles en faible courant**, **sync `HOLD`/`REL Δ`**, **bip `PC9` rapide sur HW4.0** et correctif USB-MSC Windows (`HW4.0`, `<HW4.0` et `SHA256SUMS.txt`).

---

## 🌍 Langues & Documentation

L'interface existe en **allemand, français et anglais** via le sélecteur de langue dans la barre du haut (choix mémorisé ; au premier démarrage : langue du système, sinon anglais).

* 🇬🇧 **English :** [README.md](README.md)
* 🇩🇪 **Deutsch :** [README.de.md](README.de.md)
* 🇫🇷 **Français :** [README.fr.md](README.fr.md) (ce fichier)

---

## 🚀 Installation & Téléchargements (`v1.9.12`)

Téléchargez la dernière version unifiée depuis [GitHub Releases (`v1.9.12`)](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/tag/v1.9.12) :

* **Installateur Windows (NSIS) :** [`Open2C23T-Oscilloscope.Setup.1.9.12.exe`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope.Setup.1.9.12.exe)
* **Windows Portable :** [`Open2C23T-Oscilloscope-Portable-1.9.12.exe`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope-Portable-1.9.12.exe)
* **Linux AppImage & Debian (`.deb`) :** [`Open2C23T-Oscilloscope-1.9.12.AppImage`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope-1.9.12.AppImage) · [`Open2C23T-Oscilloscope-1.9.12.deb`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope-1.9.12.deb)
* **macOS Apple Silicon (expérimental) :** [`Open2C23T-Oscilloscope-1.9.12-mac-arm64.dmg`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope-1.9.12-mac-arm64.dmg) · [`Open2C23T-Oscilloscope-1.9.12-mac-arm64.zip`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope-1.9.12-mac-arm64.zip)
* **Application Android (`.apk`) :** [`Open2C23T-Oscilloscope-Android-1.9.12.apk`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope-Android-1.9.12.apk)
* **Firmware Open2C23T (`HW4.0`, `0x08007000`) :** [`F2C23T-v1.9.12-HW4.0-08007000.bin`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/F2C23T-v1.9.12-HW4.0-08007000.bin)
* **Firmware Open2C23T (`<HW4.0`, `0x08008000`) :** [`F2C23T-v1.9.12-08008000.bin`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/F2C23T-v1.9.12-08008000.bin)
* **Manuels PDF :** [`Open2C23T-Oscilloscope_User_Manual.pdf`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope_User_Manual.pdf) · [`Open2C23T-Oscilloscope_Bedienungsanleitung.pdf`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/Open2C23T-Oscilloscope_Bedienungsanleitung.pdf)
* **Sommes de contrôle :** [`SHA256SUMS.txt`](https://github.com/Daddelgreis74/Open2C23T-Oscilloscope/releases/download/v1.9.12/SHA256SUMS.txt)

---

## 🛠️ Développement & Compilation

```bash
npm install
npm test                  # 122 tests unitaires Studio (dont i18n)
npm start                 # lancer l'application
npm run dist              # installateur Windows + version portable
npm run dist:linux        # AppImage Linux + paquet Debian
make -C firmware test     # tests firmware & layout (Linux / macOS / WSL)
make -C firmware release  # compilation HW4.0 + <HW4.0
```

---

## 🤝 Remerciements & Contributeurs

Un immense merci à **[@Renouveaux](https://github.com/Renouveaux)** pour ses contributions majeures qui ont transformé *FNIRSI 2C23T Studio* en un véritable laboratoire de mesure et d'analyse :
* **Calibration de précision :** correction de l'échelle horizontale à 12 divisions, de la formule verticale du firmware (`754 / 20000`) et du tracé net sans flou (`shadowBlur`).
* **Outils d'oscilloscope :** décodeurs de bus `UART`, `I2C` et `SPI`, curseurs de mesure, historique des captures avec superposition de référence & export CSV, mode `XY` et trace mathématique `CH1 ± CH2`.
* **Multilinguisme & qualité :** architecture i18n complète (allemand, français, anglais) avec tests unitaires automatisés (`122` tests), thème clair, raccourcis clavier et alarme sonore DMM.

Merci également à **[@rosenrot00](https://github.com/rosenrot00)** pour le développement du firmware open-source **[OpenScope-2C23T](https://github.com/rosenrot00/OpenScope-2C23T)** sur lequel repose **NeoScope-2C23T**.

---

## 📜 Licences

* **Open2C23T Studio (`src/`, `assets/`) :** [Licence MIT](LICENSE) — développé par **Daddelgreis74** (2026).
* **Firmware NeoScope-2C23T (`firmware/`) :** [GNU General Public License v3.0](firmware/LICENSE.md) — fork de `rosenrot00/OpenScope-2C23T`.
