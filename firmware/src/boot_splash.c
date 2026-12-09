#include "boot_splash.h"

#include "display.h"
#include "gfx.h"
#include "ui_fonts.h"
#include "ui_palette.h"

#include <stdint.h>

static void append_str(char *dst, uint32_t cap, uint32_t *pos, const char *src, uint32_t max_len) {
    if (!dst || !pos || !src || *pos + 1u >= cap) {
        return;
    }
    uint32_t copied = 0;
    while (src[copied] && copied < max_len && *pos + 1u < cap) {
        dst[(*pos)++] = src[copied++];
    }
    dst[*pos] = '\0';
}

void boot_splash_render(void *ctx) {
    static const int8_t ch2_wave[29] = {
        0, 6, 11, 15, 16, 15, 11, 6, 0, -6, -11, -15, -16, -15, -11, -6,
        0, 6, 11, 15, 16, 15, 11, 6, 0, -6, -11, -15, -16
    };
    static const int8_t ch1_wave[29] = {
        0, 0, 0, 0, -2, 3, -7, 14, -26, 30, -25, 20, -15, 11, -8,
        6, -4, 3, -2, 1, -1, 0, 0, 0, 0, 0, 0, 0, 0
    };
    static const uint16_t div_x[5] = {76u, 118u, 160u, 202u, 244u};
    static const uint16_t div_y[3] = {42u, 66u, 90u};

    const char *version = (const char *)ctx;

    lcd_fill(D_BG);
    if (lcd_collecting()) {
        return;
    }

    /* Oscilloscope display emblem */
    gfx_round_rect(35u, 21u, 250u, 90u, 13u, D_TRACK, D_BG);
    gfx_round_rect(36u, 22u, 248u, 88u, 12u, D_PLOT, D_TRACK);

    for (int16_t x = 46; x <= 274; x += 4) {
        lcd_pixel(x, 66, D_PLOT_DOT);
    }
    for (int16_t y = 30; y <= 102; y += 4) {
        lcd_pixel(160, y, D_PLOT_DOT);
    }
    for (uint8_t row = 0; row < 3u; ++row) {
        for (uint8_t col = 0; col < 5u; ++col) {
            lcd_pixel((int16_t)div_x[col], (int16_t)div_y[row], D_PLOT_AXIS);
        }
    }

    uint16_t ch2_color = gfx_blend(C_CH1, D_PLOT, 5u);
    for (uint8_t i = 0; i < 28u; ++i) {
        int16_t x0 = (int16_t)(48 + (int16_t)i * 8);
        int16_t x1 = (int16_t)(x0 + 8);
        int16_t y0 = (int16_t)(66 - ch2_wave[i]);
        int16_t y1 = (int16_t)(66 - ch2_wave[i + 1u]);
        gfx_line(x0, y0, x1, y1, 2u, ch2_color, D_PLOT);
    }

    uint16_t glow = gfx_blend(C_CH2, D_PLOT, 5u);
    for (uint8_t i = 0; i < 28u; ++i) {
        int16_t x0 = (int16_t)(48 + (int16_t)i * 8);
        int16_t x1 = (int16_t)(x0 + 8);
        int16_t y0 = (int16_t)(66 - ch1_wave[i]);
        int16_t y1 = (int16_t)(66 - ch1_wave[i + 1u]);
        gfx_line(x0, y0, x1, y1, 5u, glow, D_PLOT);
    }
    for (uint8_t i = 0; i < 28u; ++i) {
        int16_t x0 = (int16_t)(48 + (int16_t)i * 8);
        int16_t x1 = (int16_t)(x0 + 8);
        int16_t y0 = (int16_t)(66 - ch1_wave[i]);
        int16_t y1 = (int16_t)(66 - ch1_wave[i + 1u]);
        gfx_line(x0, y0, x1, y1, 2u, C_CH2, glow);
    }

    /* Trigger marker and channel badges inside the plot well */
    gfx_round_rect(113u, 63u, 7u, 7u, 3u, C_CH1, D_PLOT);
    gfx_text(46, 28, &font_small, "CH1", C_CH2, D_PLOT);
    gfx_text_right(274, 28, &font_small, "CH2", C_CH1, D_PLOT);

    /* Two-tone wordmark: Open (cyan) + 2C23T (bright white) */
    uint16_t w_open = gfx_text_width(&font_large, "Open");
    uint16_t w_id = gfx_text_width(&font_large, "2C23T");
    int16_t x_word = (int16_t)(((int32_t)LCD_WIDTH - (int32_t)(w_open + w_id)) / 2);
    gfx_text(x_word, 122, &font_large, "Open", C_CH2, D_BG);
    gfx_text((int16_t)(x_word + (int16_t)w_open), 122, &font_large, "2C23T", D_TEXT, D_BG);

    /* Subtitle */
    gfx_text_center(0, 156, (uint16_t)LCD_WIDTH, &font_small,
                    "2C23T \xC2\xB7 SCOPE \xC2\xB7 DMM \xC2\xB7 DDS", D_SUB, D_BG);

    /* Version + Hardware revision badge pill */
    char badge[40];
    uint32_t pos = 0;
    badge[0] = '\0';
    if (version && version[0]) {
        append_str(badge, sizeof(badge), &pos, version, 18u);
    } else {
        append_str(badge, sizeof(badge), &pos, "Open2C23T", 18u);
    }
    append_str(badge, sizeof(badge), &pos, " \xC2\xB7 ", 4u);
#if HW_TARGET_HW40
    append_str(badge, sizeof(badge), &pos, "HW4.0", 8u);
#else
    append_str(badge, sizeof(badge), &pos, "<HW4.0", 8u);
#endif

    uint16_t tw = gfx_text_width(&font_medium, badge);
    uint16_t pw = (uint16_t)(tw + 28u);
    if (pw < 100u) {
        pw = 100u;
    } else if (pw > 280u) {
        pw = 280u;
    }
    uint16_t px = (uint16_t)((LCD_WIDTH - pw) / 2u);
    gfx_round_rect((uint16_t)(px - 1u), 179u, (uint16_t)(pw + 2u), 24u, 12u, D_TRACK, D_BG);
    gfx_round_rect(px, 180u, pw, 22u, 11u, D_CARD, D_TRACK);
    int16_t ty = (int16_t)(180 + ((int16_t)22 - (int16_t)font_medium.line_height) / 2);
    gfx_text_center((int16_t)px, ty, pw, &font_medium, badge, D_GREEN, D_CARD);

    /* Bottom accent hairline */
    gfx_round_rect(104u, 218u, 112u, 3u, 1u, D_TRACK, D_BG);
    gfx_round_rect(128u, 218u, 64u, 3u, 1u, C_CH2, D_TRACK);
}
