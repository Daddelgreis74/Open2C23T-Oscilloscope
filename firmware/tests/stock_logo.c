#include "../src/stock_logo.h"

#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static void put_u16(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)v;
    p[1] = (uint8_t)(v >> 8);
}

static void put_u32(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)v;
    p[1] = (uint8_t)(v >> 8);
    p[2] = (uint8_t)(v >> 16);
    p[3] = (uint8_t)(v >> 24);
}

static void fill_bmp(uint8_t *buf, uint32_t cap, uint16_t type, uint32_t bf_size,
                     uint32_t bf_off, uint32_t w, uint32_t h_raw, uint16_t bpp) {
    memset(buf, 0, cap);
    put_u16(buf + 0, type);
    put_u32(buf + 2, bf_size);
    put_u32(buf + 10, bf_off);
    put_u32(buf + 14, 40u);
    put_u32(buf + 18, w);
    put_u32(buf + 22, h_raw);
    put_u16(buf + 26, 1u);
    put_u16(buf + 28, bpp);
}

int main(void) {
    static uint8_t buf[STOCK_LOGO_MAX_SIZE + 16u];

    assert(stock_logo_valid_size(NULL) == 0u);

    // Valid standard 320x240 RGB565 BMP (153670 bytes, bfOffBits = 70).
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 320u, 240u, 16u);
    assert(stock_logo_valid_size(buf) == 153670u);

    // Valid top-down 320x240 RGB565 BMP (negative height, max size 153672).
    fill_bmp(buf, sizeof(buf), 0x4D42u, STOCK_LOGO_MAX_SIZE, 72u, 320u, (uint32_t)(-240), 16u);
    assert(stock_logo_valid_size(buf) == STOCK_LOGO_MAX_SIZE);

    // Minimal 2x2 BMP and odd-width 3x2 BMP (stride rounded up to even width).
    fill_bmp(buf, sizeof(buf), 0x4D42u, 78u, 70u, 2u, 2u, 16u);
    assert(stock_logo_valid_size(buf) == 78u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 86u, 70u, 3u, 2u, 16u);
    assert(stock_logo_valid_size(buf) == 86u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 84u, 70u, 3u, 2u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);

    // Staged stock V2.1.0 corruption (0x22) and blank erased flash (0xFF).
    memset(buf, 0x22, sizeof(buf));
    assert(stock_logo_valid_size(buf) == 0u);
    memset(buf, 0xFF, sizeof(buf));
    assert(stock_logo_valid_size(buf) == 0u);

    // Invalid size, offsets, dimensions, INT32_MIN height, and color depth.
    fill_bmp(buf, sizeof(buf), 0x4D42u, STOCK_LOGO_MAX_SIZE + 2u, 70u, 320u, 240u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 52u, 52u, 1u, 1u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 78u, 50u, 2u, 2u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 78u, 80u, 2u, 2u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 0u, 240u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 321u, 240u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 320u, 0u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 320u, 241u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 320u, (uint32_t)(-241), 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 320u, 0x80000000u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153670u, 70u, 320u, 240u, 24u);
    assert(stock_logo_valid_size(buf) == 0u);
    fill_bmp(buf, sizeof(buf), 0x4D42u, 153668u, 70u, 320u, 240u, 16u);
    assert(stock_logo_valid_size(buf) == 0u);

    puts("stock_logo: factory BMP validation checks passed");
    return 0;
}
