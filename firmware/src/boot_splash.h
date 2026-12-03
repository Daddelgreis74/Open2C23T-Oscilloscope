#pragma once

#include <stdint.h>

enum {
    BOOT_SPLASH_HOLD_MS = 1100u,
};

void boot_splash_render(void *ctx);
