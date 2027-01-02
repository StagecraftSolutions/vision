// Ersatz für die NDI-Laufzeit, nur für probe.mjs: eine Quelle mit rotem Bild, 64 × 36. Prüft, ob das fertige Programm
// eine Bibliothek laden und mit den Datenstrukturen von NDI 5 und 6 umgehen kann. Von NDI selbst ist hier nichts enthalten.
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#ifdef _WIN32
#define OUT __declspec(dllexport)
#else
#define OUT
#endif
typedef struct { const char *name, *url; } Source;
typedef struct { Source source; int32_t color, bandwidth; bool fields; const char *me; } Create;
typedef struct { int32_t w, h; uint32_t kind; int32_t n, d; float ratio; int32_t type; int64_t code; uint8_t *data; int32_t stride; const char *meta; int64_t at; } Video;
static Source list[1] = {{"PROBE (Rot)", "127.0.0.1"}};
static uint8_t pic[36][64 * 2 + 16];
static int calls = 0;
OUT bool NDIlib_initialize(void) { return true; }
OUT void NDIlib_destroy(void) {}
OUT void *NDIlib_find_create_v2(const void *c) { return c ? (void *)list : 0; }
OUT void NDIlib_find_destroy(void *f) { (void)f; }
OUT const Source *NDIlib_find_get_current_sources(void *f, uint32_t *n) { (void)f; *n = 1; return list; }
OUT void *NDIlib_recv_create_v3(const Create *c) { return strcmp(c->source.name, list[0].name) || strcmp(c->me, "Vision") || c->bandwidth != 100 || c->color != 1 || c->fields ? 0 : (void *)pic; }
OUT void NDIlib_recv_destroy(void *r) { (void)r; }
OUT int32_t NDIlib_recv_capture_v3(void *r, Video *v, void *a, void *m, uint32_t wait) {
  (void)r; if (a || m || wait || ++calls % 4) return 0;
  for (int y = 0; y < 36; y++) for (int x = 0; x < 64; x += 2) { uint8_t *p = pic[y] + x * 2; p[0] = 102; p[1] = p[3] = 63; p[2] = 240; }
  memset(v, 0, sizeof *v); v->w = 64; v->h = 36; v->kind = 0x59565955; v->data = pic[0]; v->stride = sizeof pic[0]; return 1;
}
OUT void NDIlib_recv_free_video_v2(void *r, const Video *v) { (void)r; (void)v; }
