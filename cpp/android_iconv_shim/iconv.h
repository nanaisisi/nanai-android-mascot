#ifndef NANAI_ANDROID_ICONV_SHIM_H
#define NANAI_ANDROID_ICONV_SHIM_H

#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef void* iconv_t;

iconv_t nanai_iconv_open(const char* tocode, const char* fromcode);
size_t nanai_iconv(
    iconv_t cd,
    char** inbuf,
    size_t* inbytesleft,
    char** outbuf,
    size_t* outbytesleft
);
int nanai_iconv_close(iconv_t cd);

#ifdef __cplusplus
}
#endif

#define iconv_open nanai_iconv_open
#define iconv nanai_iconv
#define iconv_close nanai_iconv_close

#endif // NANAI_ANDROID_ICONV_SHIM_H
