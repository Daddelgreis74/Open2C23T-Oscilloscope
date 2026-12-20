#pragma once

#include <stdint.h>

#include "dmm.h"

void ui_init(void);
void ui_redraw(void);
void ui_handle_keys(uint32_t events);
void ui_tick(uint32_t elapsed_ms);
#if LEGACY_RING_TRIGGER && SCOPE_HW_CAPTURE
uint8_t ui_scope_idle(void);
#endif
void ui_scope_frequency_text(char out[12], uint8_t idx);
void ui_set_load_sample(uint32_t active_ticks, uint32_t idle_ticks);
void ui_dmm_measurement_updated(uint8_t changed);
void ui_note_runtime_settings(void);
uint8_t ui_consume_beep_preview(void);
uint8_t ui_auto_sleep_due(void);
uint8_t ui_diode_beep_enabled(void);
uint8_t ui_live_beep_enabled(void);
void ui_set_live_wire_detected(uint8_t detected);
void ui_set_dmm_mode(uint8_t mode);
void ui_dmm_send_usb_telemetry(void);
void ui_dmm_send_usb_state(void);
void ui_dmm_set_hold(uint8_t mode);
void ui_dmm_set_rel(uint8_t mode);
void ui_set_main_mode(uint8_t mode);
void ui_scope_set_running(uint8_t run);
void ui_scope_trigger_auto(void);
void ui_scope_step_timebase(int8_t dir);
void ui_scope_step_vdiv(uint8_t ch, int8_t dir);
void ui_scope_send_usb_state(void);
void ui_scope_set_timebase(uint8_t idx);
void ui_scope_set_vdiv(uint8_t ch, uint8_t range);
void ui_scope_set_coupling(uint8_t ch, uint8_t dc);
void ui_scope_set_channel_enabled(uint8_t ch, uint8_t enabled);
void ui_scope_set_trigger(uint8_t mode, uint8_t src, uint8_t edge, uint8_t level);
void ui_request_screenshot(void);
void ui_inject_keys(uint32_t events);
void ui_gen_set_output(uint8_t run);
void ui_gen_set_frequency(uint32_t hz);
void ui_gen_set_wave(uint8_t wave);
void ui_gen_set_amplitude(uint8_t tenths_v);
void ui_gen_set_duty(uint8_t duty_percent);
uint8_t ui_gen_is_running(void);
uint32_t ui_gen_frequency(void);
uint8_t ui_gen_wave(void);
uint8_t ui_gen_amplitude(void);
uint8_t ui_gen_duty(void);
void ui_gen_set_sweep(uint8_t mode, uint16_t ms, uint32_t start_hz, uint32_t stop_hz);
void ui_gen_set_fm(uint8_t mode, uint8_t source, uint32_t freq_hz);
uint8_t ui_gen_sweep_mode(void);
uint16_t ui_gen_sweep_ms(void);
uint32_t ui_gen_sweep_start_hz(void);
uint32_t ui_gen_sweep_stop_hz(void);
uint8_t ui_gen_fm_mode(void);
uint8_t ui_gen_fm_source(void);
uint32_t ui_gen_fm_freq_hz(void);
void ui_bode_start(uint32_t start_hz, uint32_t stop_hz, uint8_t steps);
void ui_bode_stop(void);
const char *ui_firmware_version(void);
