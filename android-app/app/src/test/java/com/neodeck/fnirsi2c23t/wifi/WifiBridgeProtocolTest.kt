package com.neodeck.fnirsi2c23t.wifi

import org.junit.Assert.assertEquals
import org.junit.Test

class WifiBridgeProtocolTest {
    @Test
    fun buildsCleanDiscoveryBeacon() {
        assertEquals(
            "FNIRSI-2C23T-BRIDGE,192.168.178.42,2323,Lenovo Tab M10",
            WifiBridgeProtocol.buildBeacon("192.168.178.42", 2323, "Lenovo,Tab\nM10")
        )
        assertEquals(
            "FNIRSI-2C23T-BRIDGE,10.0.0.5,2323,Android Tablet",
            WifiBridgeProtocol.buildBeacon("10.0.0.5", deviceName = "   ")
        )
    }
}
