#include <assert.h>
#include <stdint.h>
#include <stdio.h>

#include "../src/boot_splash.h"
#include "../src/display.h"
#include "../src/ui_palette.h"

#ifndef HW_TARGET_HW40
#define HW_TARGET_HW40 0
#endif

static uint16_t fb[LCD_WIDTH * LCD_HEIGHT];
static uint8_t collecting;
static uint32_t dirty_marks;
static uint32_t pixel_writes;
static uint16_t last_x;
static uint16_t last_y;
static uint16_t last_w;
static uint16_t last_h;

uint8_t lcd_collecting(void) {
    return collecting;
}

void lcd_mark_dirty(uint16_t x, uint16_t y, uint16_t w, uint16_t h) {
    assert(collecting);
    assert(w > 0u && h > 0u);
    assert((uint32_t)x + w <= LCD_WIDTH);
    assert((uint32_t)y + h <= LCD_HEIGHT);
    last_x = x;
    last_y = y;
    last_w = w;
    last_h = h;
    ++dirty_marks;
}

void lcd_pixel(int16_t x, int16_t y, uint16_t color) {
    assert(!collecting);
    if (x >= 0 && y >= 0 && x < (int16_t)LCD_WIDTH && y < (int16_t)LCD_HEIGHT) {
        fb[(uint32_t)y * LCD_WIDTH + (uint32_t)x] = color;
    }
    ++pixel_writes;
}

void lcd_rect(uint16_t x, uint16_t y, uint16_t w, uint16_t h, uint16_t color) {
    if (collecting) {
        lcd_mark_dirty(x, y, w, h);
        return;
    }
    assert((uint32_t)x + w <= LCD_WIDTH);
    assert((uint32_t)y + h <= LCD_HEIGHT);
    for (uint16_t row = y; row < (uint16_t)(y + h); ++row) {
        for (uint16_t col = x; col < (uint16_t)(x + w); ++col) {
            fb[(uint32_t)row * LCD_WIDTH + col] = color;
            ++pixel_writes;
        }
    }
}

void lcd_fill(uint16_t color) {
    lcd_rect(0u, 0u, (uint16_t)LCD_WIDTH, (uint16_t)LCD_HEIGHT, color);
}

static void reset_fb(uint16_t sentinel) {
    for (uint32_t i = 0; i < LCD_WIDTH * LCD_HEIGHT; ++i) {
        fb[i] = sentinel;
    }
    dirty_marks = 0u;
    pixel_writes = 0u;
}

static uint8_t region_has_color(uint16_t x0, uint16_t y0, uint16_t x1, uint16_t y1, uint16_t color) {
    for (uint16_t y = y0; y <= y1 && y < LCD_HEIGHT; ++y) {
        for (uint16_t x = x0; x <= x1 && x < LCD_WIDTH; ++x) {
            if (fb[(uint32_t)y * LCD_WIDTH + x] == color) {
                return 1u;
            }
        }
    }
    return 0u;
}

static void test_collect_pass(void) {
    reset_fb(0xFFFFu);
    collecting = 1u;
    boot_splash_render((void *)"v1.3.0");
    assert(dirty_marks == 1u);
    assert(last_x == 0u && last_y == 0u && last_w == LCD_WIDTH && last_h == LCD_HEIGHT);
    assert(pixel_writes == 0u);
    assert(fb[0] == 0xFFFFu);
}

static void test_render_v130(void) {
    reset_fb(0xFFFFu);
    collecting = 0u;
    boot_splash_render((void *)"v1.3.0");
    assert(dirty_marks == 0u);
    assert(pixel_writes > 0u);

    /* Corners stay clean dark background */
    assert(fb[0] == D_BG);
    assert(fb[LCD_WIDTH - 1u] == D_BG);
    assert(fb[(LCD_HEIGHT - 1u) * LCD_WIDTH] == D_BG);
    assert(fb[LCD_HEIGHT * LCD_WIDTH - 1u] == D_BG);

    /* Oscilloscope plot well + waveforms */
    assert(region_has_color(36u, 22u, 283u, 109u, D_PLOT));
    assert(region_has_color(36u, 22u, 283u, 109u, C_CH2));
    assert(region_has_color(36u, 22u, 283u, 109u, C_CH1));

    /* Wordmark (Neo in cyan, Scope in bright white) */
    assert(region_has_color(40u, 122u, 279u, 152u, C_CH2));
    assert(region_has_color(40u, 122u, 279u, 152u, D_TEXT));

    /* Subtitle */
    assert(region_has_color(20u, 156u, 299u, 170u, D_SUB));

    /* Version + HW pill */
    assert(region_has_color(20u, 180u, 299u, 202u, D_CARD));
    assert(region_has_color(20u, 180u, 299u, 202u, D_GREEN));

    /* Bottom accent hairline */
    assert(region_has_color(104u, 218u, 215u, 221u, C_CH2));
}

static void test_edge_versions(void) {
    static const char *const cases[] = {
        NULL,
        "",
        "v1234567890-extra-long-version-string-for-truncation-test-end",
    };
    collecting = 0u;
    for (uint32_t i = 0; i < sizeof(cases) / sizeof(cases[0]); ++i) {
        reset_fb(0x0000u);
        boot_splash_render((void *)(uintptr_t)cases[i]);
        assert(fb[0] == D_BG);
        assert(region_has_color(40u, 122u, 279u, 152u, C_CH2));
        assert(region_has_color(20u, 180u, 299u, 202u, D_CARD));
        assert(region_has_color(20u, 180u, 299u, 202u, D_GREEN));
    }
}

int main(void) {
    test_collect_pass();
    test_render_v130();
    test_edge_versions();
    printf("boot splash checks passed (%s)\n", HW_TARGET_HW40 ? "HW4.0" : "<HW4.0");
    return 0;
}
