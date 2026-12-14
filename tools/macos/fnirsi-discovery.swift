import Foundation
import IOKit

func hasFnirsiAncestor(_ service: io_registry_entry_t) -> Bool {
    var current = service
    var ownsCurrent = false

    defer {
        if ownsCurrent {
            IOObjectRelease(current)
        }
    }

    while true {
        let vendor = IORegistryEntryCreateCFProperty(
            current,
            "idVendor" as CFString,
            kCFAllocatorDefault,
            0
        )?.takeRetainedValue() as? NSNumber

        let product = IORegistryEntryCreateCFProperty(
            current,
            "idProduct" as CFString,
            kCFAllocatorDefault,
            0
        )?.takeRetainedValue() as? NSNumber

        if vendor?.intValue == 0x2E3C &&
           product?.intValue == 0x5720 {
            return true
        }

        var parent: io_registry_entry_t = 0
        let result = IORegistryEntryGetParentEntry(
            current,
            kIOServicePlane,
            &parent
        )

        if result != KERN_SUCCESS {
            return false
        }

        if ownsCurrent {
            IOObjectRelease(current)
        }

        current = parent
        ownsCurrent = true
    }
}

let matching = IOServiceMatching("IOMedia")

var iterator: io_iterator_t = 0
let result = IOServiceGetMatchingServices(
    kIOMainPortDefault,
    matching,
    &iterator
)

guard result == KERN_SUCCESS else {
    print("IOKit query failed:", result)
    exit(1)
}

defer { IOObjectRelease(iterator) }

var disks: [String] = []

while true {
    let service = IOIteratorNext(iterator)
    if service == 0 { break }

    defer { IOObjectRelease(service) }

    if let value = IORegistryEntryCreateCFProperty(
        service,
        "BSD Name" as CFString,
        kCFAllocatorDefault,
        0
    )?.takeRetainedValue() as? String {
        if hasFnirsiAncestor(service) {
            disks.append(value)
        }
    }
}

let jsonResult = ["disks": disks.sorted()]

do {
    let data = try JSONSerialization.data(
        withJSONObject: jsonResult,        options: [.sortedKeys]
    )

    if let json = String(data: data, encoding: .utf8) {
        print(json)
    }
} catch {
    fputs("JSON encoding failed\n", stderr)
    exit(1)
}
