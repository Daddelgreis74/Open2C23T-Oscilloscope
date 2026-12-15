# macOS Support (Experimental)

Open2C23T-Oscilloscope includes experimental native support for
Apple Silicon Macs.

This implementation has been tested with a FNIRSI 2C23T running
original stock firmware 2.1.0.

## Supported functionality

The following functionality has been verified on Apple Silicon:

- USB device detection using Swift and IOKit.
- Automatic detection of device connection and disconnection.
- USB mass-storage discovery and mount-point resolution.
- Screenshot browsing and viewing.
- Asynchronous device discovery.
- Local CSV export with destination safety checks.

The application identifies the FNIRSI hardware using USB vendor
ID `0x2E3C` and product ID `0x5720`.

## Requirements

For building from source:

- An Apple Silicon Mac.
- macOS with Xcode and the Swift compiler available.
- Node.js and npm.
- Git.

The compiled application includes the native Swift discovery helper.
End users do not need Xcode to run the compiled helper.

## Building from source

The experimental macOS implementation is currently available on
the `feature/macos-apple-silicon` development branch.

Obtain a copy of this branch before building.

Install dependencies:

```bash
npm install
```

Build the ARM64 application:

```bash
npm run dist:mac
```

This command:

1. Compiles `tools/macos/fnirsi-discovery.swift`.
2. Builds the Electron application for ARM64.
3. Bundles the Swift helper inside the application resources.

The unpacked application is generated at:

`dist/mac-arm64/Open2C23T-Oscilloscope.app`

Launch it using:

```bash
open "dist/mac-arm64/Open2C23T-Oscilloscope.app"
```

## USB discovery

The native discovery helper uses IOKit to identify storage devices
associated with the FNIRSI USB vendor and product IDs.

The helper returns BSD disk identifiers as JSON.

The JavaScript device manager then resolves the corresponding
mounted volumes using macOS system utilities.

Discovery is asynchronous and includes subprocess timeout handling.

The implementation does not depend on a fixed BSD disk identifier
or volume name.

## Firmware support

### Original FNIRSI firmware

USB storage detection and screenshot browsing have been tested
with stock firmware 2.1.0.

When the firmware cannot be identified from available information,
the application displays:

`FNIRSI 2C23T (firmware unknown)`

This does not indicate a device malfunction.

### OpenScope firmware

The OpenScope firmware implements USB CDC communication.

Live USB CDC communication with OpenScope firmware has not yet
been hardware-validated on macOS.

## Safety restrictions

The experimental macOS implementation disables:

- Firmware flashing through the application.
- Writing arbitrary waveform CSV files to the device.

Local CSV export remains available, subject to destination checks.

The application attempts to reject exports targeting protected
FNIRSI storage or destinations that cannot be verified.

These checks are safeguards, not a complete filesystem security
boundary. Filesystem changes between validation and writing
remain a limitation.

Do not use the experimental macOS application to install firmware.

## Screenshot handling

Screenshots stored on the FNIRSI USB volume can be browsed and opened.

The screenshot browser ignores macOS AppleDouble metadata files
whose names begin with `._`.

macOS may create these metadata files on FAT volumes when accessing
files. Filtering prevents them from appearing as screenshots but
does not prevent their creation.

## Testing

Run the JavaScript regression suite:

```bash
npm test
```

The macOS implementation has been tested with:

- FNIRSI powered on and connected.
- FNIRSI powered off and disconnected.
- Automatic connection-status updates.
- Four BMP screenshots.
- Successful screenshot viewing.
- Responsive Electron interface during device reconnection.

The test suite also covers several discovery failure conditions,
including missing helpers, malformed output, unsuccessful execution,
empty results and helper timeouts.

## Known limitations

- Only Apple Silicon ARM64 packaging has been hardware-tested.
- macOS application builds are currently unsigned.
- Live USB CDC communication has not been hardware-tested.
- Firmware installation is disabled.
- Device storage writes are restricted.
- macOS may create AppleDouble metadata files.
- Windows and Linux packaging has not been independently
  revalidated as part of this macOS contribution.

## Development status

This is an experimental contribution intended for upstream review.

It should not be considered an official macOS release until the
maintainers have reviewed and accepted the implementation.
