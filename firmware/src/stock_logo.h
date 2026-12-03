#pragma once

#include <stdint.h>

enum {
    STOCK_LOGO_BASE     = 0x080C0000u,
    STOCK_LOGO_MAX_SIZE = 0x00025848u, // 153672 bytes (stock V2.1.0 limit at 0x08009D40)
    STOCK_LOGO_MIN_SIZE = 54u,         // Windows BMP header
    STOCK_LOGO_MAX_W    = 320u,
    STOCK_LOGO_MAX_H    = 240u,
};

#define STOCK_LOGO_FAT_NAME "LOGO2C23BMP"

const uint8_t *stock_logo_source(void);
uint32_t stock_logo_valid_size(const uint8_t *data);
