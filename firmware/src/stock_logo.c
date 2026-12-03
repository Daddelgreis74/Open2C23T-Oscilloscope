#include "stock_logo.h"

static uint16_t stock_logo_le16(const uint8_t *p) {
    return (uint16_t)p[0] | ((uint16_t)p[1] << 8);
}

static uint32_t stock_logo_le32(const uint8_t *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

#ifndef STOCK_LOGO_CUSTOM_SOURCE
const uint8_t *stock_logo_source(void) {
    return (const uint8_t *)(uintptr_t)STOCK_LOGO_BASE;
}
#endif

uint32_t stock_logo_valid_size(const uint8_t *data) {
    uint16_t bf_type;
    uint32_t bf_size;
    uint32_t bf_off_bits;
    uint32_t bi_width;
    uint32_t bi_height_raw;
    uint32_t abs_h;
    uint16_t bi_bit_count;
    uint32_t stride_w;

    if (!data) {
        return 0u;
    }

    bf_type = stock_logo_le16(data + 0);
    if (bf_type != 0x4D42u) { // "BM"
        return 0u;
    }

    bf_size = stock_logo_le32(data + 2);
    if (bf_size < STOCK_LOGO_MIN_SIZE || bf_size > STOCK_LOGO_MAX_SIZE) {
        return 0u;
    }

    bf_off_bits = stock_logo_le32(data + 10);
    if (bf_off_bits < STOCK_LOGO_MIN_SIZE || bf_off_bits > bf_size) {
        return 0u;
    }

    bi_width = stock_logo_le32(data + 18);
    if (bi_width == 0u || bi_width > STOCK_LOGO_MAX_W) {
        return 0u;
    }

    bi_height_raw = stock_logo_le32(data + 22);
    if (bi_height_raw == 0u || bi_height_raw == 0x80000000u) {
        return 0u;
    }
    abs_h = (bi_height_raw & 0x80000000u) ? (uint32_t)(0u - bi_height_raw) : bi_height_raw;
    if (abs_h == 0u || abs_h > STOCK_LOGO_MAX_H) {
        return 0u;
    }

    bi_bit_count = stock_logo_le16(data + 28);
    if (bi_bit_count != 16u) {
        return 0u;
    }

    // Stock V2.1.0 Show_Boot_Logo (0x0800C216) pads odd widths up by 1 pixel.
    stride_w = bi_width + (bi_width & 1u);
    if ((uint64_t)stride_w * (uint64_t)abs_h * 2u > (uint64_t)(bf_size - bf_off_bits)) {
        return 0u;
    }

    return bf_size;
}
